package cn.senzhi.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * 统一的大模型 HTTP 客户端：直接读取 model-config/text.json 与 vision.json 中的 active 供应商，
 * 使用 Java HttpClient 调用 OpenAI 兼容（如 DeepSeek）或本地 Ollama 接口，无需额外 Python 服务。
 */
@Service
public class AiClient {
  public record Endpoint(String protocol, String url, String model, String apiKey, JsonNode options) {
    boolean ready() {
      if (url == null || url.isBlank() || model == null || model.isBlank()) return false;
      if (apiKey != null && !apiKey.isBlank()) return true;
      String host = URI.create(url).getHost();
      return "127.0.0.1".equals(host) || "localhost".equalsIgnoreCase(host);
    }
  }

  public record Reply(String content, String model, long generatedTokens, long elapsedMillis) {
    public Map<String, Object> provenance() {
      return Map.of(
          "model", model,
          "generatedTokens", generatedTokens,
          "inferenceMs", elapsedMillis,
          "device", "云端 API");
    }
  }

  public static final class Failure extends RuntimeException {
    public Failure(String message) {
      super(message);
    }
  }

  private final ObjectMapper json;
  private final Duration timeout;
  private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
  private final Endpoint textEndpoint;
  private final Endpoint visionEndpoint;

  public AiClient(
      ObjectMapper json,
      @Value("${SENZHI_MODEL_CONFIG:model-config}") Path configDir,
      @Value("${senzhi.ai.timeout-seconds:120}") long seconds) {
    this.json = json;
    this.timeout = Duration.ofSeconds(seconds);
    this.textEndpoint = loadEndpoint(configDir.resolve("text.json"));
    this.visionEndpoint = loadEndpoint(configDir.resolve("vision.json"));
  }

  private Endpoint loadEndpoint(Path file) {
    if (!Files.exists(file)) return null;
    try {
      JsonNode root = json.readTree(file.toFile());
      String active = root.path("active").asText("");
      if (active.isBlank()) return null;
      JsonNode node = root.path("providers").path(active);
      if (!node.isObject()) return null;
      return new Endpoint(
          node.path("protocol").asText("chat-completions"),
          node.path("url").asText("").strip(),
          node.path("model").asText("").strip(),
          node.path("apiKey").asText("").strip(),
          node.path("options"));
    } catch (IOException e) {
      throw new IllegalArgumentException("无法读取模型配置文件：" + file.getFileName(), e);
    }
  }

  public boolean textReady() {
    return textEndpoint != null && textEndpoint.ready();
  }

  public boolean visionReady() {
    return visionEndpoint != null && visionEndpoint.ready();
  }

  public String textModel() {
    return textEndpoint == null ? "" : textEndpoint.model();
  }

  public String visionModel() {
    return visionEndpoint == null ? "" : visionEndpoint.model();
  }

  /** 返回当前文本与视觉模型的可用状态，供前端 GET /api/ai/models 展示。 */
  public Map<String, Object> status() {
    var result = new LinkedHashMap<String, Object>();
    result.put("text", textModel());
    result.put("vision", visionModel());
    result.put("textAvailable", textReady());
    result.put("visionAvailable", visionReady());
    return result;
  }

  /** 自然问答调用：将系统提示词、历史消息、当前问题（及可选图片）发给大模型。 */
  public Reply askText(
      String systemPrompt, List<Map<String, String>> history, String question, String base64Jpeg) {
    Endpoint ep = (base64Jpeg != null && visionReady()) ? visionEndpoint : textEndpoint;
    if (ep == null || !ep.ready()) throw new Failure("请先在 model-config/text.json 中配置模型地址与 API Key");

    ObjectNode body = json.createObjectNode().put("model", ep.model()).put("max_tokens", 900).put("temperature", 0.2);
    ArrayNode messages = body.putArray("messages");
    messages.addObject().put("role", "system").put("content", systemPrompt);
    for (Map<String, String> turn : history) {
      messages.addObject().put("role", turn.get("role")).put("content", turn.get("content"));
    }
    ObjectNode userMsg = messages.addObject().put("role", "user");
    if (base64Jpeg == null) {
      userMsg.put("content", question);
    } else {
      ArrayNode parts = userMsg.putArray("content");
      parts.addObject().put("type", "image_url").putObject("image_url")
          .put("url", "data:image/jpeg;base64," + base64Jpeg);
      parts.addObject().put("type", "text").put("text", question);
    }
    return send(ep, body);
  }

  /** 视觉识别 / 无人机目标计数调用：要求模型返回严格 JSON 结构。 */
  public Reply askVisionJson(String prompt, String base64Jpeg, JsonNode schema, int maxTokens) {
    if (!visionReady()) throw new Failure("请先在 model-config/vision.json 中配置视觉模型与 API Key");
    ObjectNode body = json.createObjectNode()
        .put("model", visionEndpoint.model())
        .put("max_tokens", maxTokens)
        .put("temperature", 0.0);
    body.putObject("response_format").put("type", "json_object");
    ArrayNode messages = body.putArray("messages");
    messages.addObject().put("role", "system")
        .put("content", "请严格输出合法的 JSON 对象，不要附加 Markdown 代码块或额外解释。结构要求：" + schema);
    ArrayNode parts = messages.addObject().put("role", "user").putArray("content");
    parts.addObject().put("type", "image_url").putObject("image_url")
        .put("url", "data:image/jpeg;base64," + base64Jpeg);
    parts.addObject().put("type", "text").put("text", prompt);
    return send(visionEndpoint, body);
  }

  private Reply send(Endpoint ep, ObjectNode body) {
    if ("ollama".equals(ep.protocol())) body.put("stream", false);
    if (ep.options() != null && ep.options().isObject()) {
      ep.options().fields().forEachRemaining(e -> body.set(e.getKey(), e.getValue()));
    }
    long start = System.nanoTime();
    try {
      var req = HttpRequest.newBuilder(URI.create(ep.url()))
          .timeout(timeout)
          .header("Content-Type", "application/json");
      if (!ep.apiKey().isBlank()) req.header("Authorization", "Bearer " + ep.apiKey());
      var res = http.send(
          req.POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body))).build(),
          HttpResponse.BodyHandlers.ofString());
      if (res.statusCode() / 100 != 2) {
        throw new Failure("模型接口返回 HTTP " + res.statusCode());
      }
      JsonNode root = json.readTree(res.body());
      String raw = "ollama".equals(ep.protocol())
          ? root.path("message").path("content").asText("")
          : root.at("/choices/0/message/content").asText("");
      String content = raw.replaceAll("(?s)<think>.*?</think>", "")
          .replaceAll("(?s)^```(?:json)?\\s*|\\s*```$", "")
          .strip();
      if (content.isEmpty()) throw new Failure("模型没有返回有效内容");
      long tokens = "ollama".equals(ep.protocol())
          ? root.path("eval_count").asLong()
          : root.at("/usage/completion_tokens").asLong();
      return new Reply(content, ep.model(), tokens, (System.nanoTime() - start) / 1_000_000);
    } catch (java.net.http.HttpTimeoutException e) {
      throw new Failure("等待模型响应超时，请稍后重试");
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new Failure("模型请求已中断");
    } catch (IOException e) {
      throw new Failure("无法连接模型服务：" + e.getMessage());
    }
  }
}
