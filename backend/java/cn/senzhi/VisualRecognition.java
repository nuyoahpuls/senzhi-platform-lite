package cn.senzhi;

import cn.senzhi.ai.AiClient;
import cn.senzhi.ai.ImagePixels;
import cn.senzhi.ai.VisionPrompts;
import com.fasterxml.jackson.databind.JsonNode;
import java.io.IOException;
import java.util.*;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;

@Service
public class VisualRecognition {
  private final Store store;
  private final SpeciesNameResolver names;
  private final MediaService media;
  private final AiClient client;

  VisualRecognition(
      Store store,
      MediaService media,
      AiClient client,
      SpeciesNameResolver names) {
    this.names = names;
    this.store = store;
    this.media = media;
    this.client = client;
  }

  String pixels(Actor actor, long id) {
    store.validateFile(actor, id);
    var file = media.open(actor, id);
    var type = file.getHeaders().getContentType();
    Problem.check(
        type != null && (MediaType.IMAGE_JPEG.includes(type) || MediaType.IMAGE_PNG.includes(type)),
        "请选择 JPEG 或 PNG 照片");
    try {
      return ImagePixels.encode(file.getBody());
    } catch (IOException e) {
      throw Problem.bad("无法读取照片像素，请检查图像是否完整及尺寸是否过大");
    }
  }

  Values recognize(String mode, String pixels) {
    boolean count = mode.equals("无人机目标计数");
    String group =
        switch (mode) {
          case "植物识别" -> "植物";
          case "动植物识别" -> "动植物";
          default -> "动物";
        };
    if (!client.visionReady()) {
      return simulateVision(count, group);
    }
    var reply =
        client.askVisionJson(
            count ? VisionPrompts.ANIMALS : VisionPrompts.species(group),
            pixels,
            count ? VisionPrompts.COUNT : VisionPrompts.SPECIES,
            count ? 1400 : 440);
    Values result = new Values(reply.provenance());
    result.put("mode", "视觉模型");
    result.put("source", reply.model());
    try {
      var parsed = Values.JSON.readTree(reply.content());
      if (!parsed.path("evidence").isTextual()) throw invalid();
      result.put("evidence", parsed.get("evidence").asText());
      if (count) {
        var boxes = boxes(parsed.path("boxes"));
        result.put("boxes", boxes);
        result.put("count", boxes.size());
      } else {
        result.put("candidates", candidates(parsed.path("candidates"), group));
      }
      return result;
    } catch (IOException e) {
      throw invalid();
    }
  }

  private Values simulateVision(boolean count, String group) {
    Values result = Values.of(
        "mode", "模拟结果",
        "source", "本地图鉴模拟接口",
        "evidence", "未配置视觉模型密钥，当前返回可重复验证的模拟结果");
    if (count) {
      var boxes = List.of(List.of(0.15, 0.25, 0.22, 0.35), List.of(0.52, 0.30, 0.20, 0.32));
      result.put("boxes", boxes);
      result.put("count", boxes.size());
      return result;
    }
    String cat = "植物".equals(group) ? "植物" : "动物";
    List<Item> species = store.mapper().list(
        Actor.guest(), Values.of("kind", "species", "category", cat, "publicOnly", true), 2, 0);
    var candidates = new ArrayList<Values>();
    double[] scores = {0.88, 0.45};
    for (int i = 0; i < species.size(); i++) {
      Item s = species.get(i);
      candidates.add(Values.of(
          "id", s.id,
          "name", s.title,
          "latin", s.getDetails().str("latin"),
          "score", scores[i]));
    }
    result.put("candidates", candidates);
    return result;
  }

  private static AiClient.Failure invalid() {
    return new AiClient.Failure("视觉模型未返回完整的结构化结果，请重试或更换照片");
  }

  private List<Values> candidates(JsonNode array, String group) {
    if (!array.isArray() || array.size() > 3) throw invalid();
    var unique = new LinkedHashMap<CandidateName, Values>();
    for (var entry : array) {
      String name = entry.path("name").asText("").strip(),
          latin = entry.path("latin").asText("").strip();
      var confidence = entry.path("confidence");
      if (name.isEmpty()
          || name.length() > 160
          || latin.length() > 180
          || !confidence.isIntegralNumber()
          || confidence.asInt() < 0
          || confidence.asInt() > 100) throw invalid();
      var candidate = names.resolve(group, name, latin, confidence.asInt() / 100.0);
      var scientific =
          candidate.containsKey("modelLatin")
              ? candidate.str("modelLatin")
              : candidate.str("latin");
      var key =
          new CandidateName(
              candidate.str("name").toLowerCase(Locale.ROOT), scientific.toLowerCase(Locale.ROOT));
      var previous = unique.get(key);
      if (previous == null || candidate.number("score") > previous.number("score"))
        unique.put(key, candidate);
    }
    return unique.values().stream()
        .sorted(Comparator.comparingDouble((Values c) -> c.number("score")).reversed())
        .toList();
  }

  private record CandidateName(String name, String latin) {}

  private static List<List<Double>> boxes(JsonNode array) {
    if (!array.isArray() || array.size() > 100) throw invalid();
    Set<List<Double>> result = new LinkedHashSet<>();
    for (var box : array) {
      if (!box.isArray() || box.size() != 4) throw invalid();
      for (var coordinate : box)
        if (!coordinate.isIntegralNumber() || coordinate.asInt() < 0 || coordinate.asInt() > 1000)
          throw invalid();
      int x = box.get(0).asInt(),
          y = box.get(1).asInt(),
          w = box.get(2).asInt() - x,
          h = box.get(3).asInt() - y;
      if (w <= 0 || h <= 0) throw invalid();
      result.add(List.of(x / 1000.0, y / 1000.0, w / 1000.0, h / 1000.0));
    }
    return List.copyOf(result);
  }
}
