package cn.senzhi.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

/** 从对应任务的 JSON 文件中取出 active 指定的供应商。 */
record ModelProfile(String protocol, String url, String model, String key, JsonNode config) {
  static ModelProfile read(ObjectMapper json, Path dir, String filename) {
    Path file = dir.resolve(filename);
    if (!Files.exists(file)) return null;
    try {
      JsonNode root = json.readTree(file.toFile());
      if (root == null || !root.path("active").isTextual()) throw new IllegalArgumentException();
      String active = root.get("active").asText();
      if (active.isBlank()) return null;
      JsonNode item = root.path("providers").path(active);
      for (String field : new String[]{"protocol", "url", "model"}) {
        if (!item.path(field).isTextual() || item.path(field).asText().isBlank())
          throw new IllegalArgumentException();
      }
      return new ModelProfile(item.get("protocol").asText(), item.get("url").asText(),
          item.get("model").asText(), item.path("apiKey").asText(""), item);
    } catch (IOException | IllegalArgumentException e) {
      throw new IllegalArgumentException("请检查 model-config/" + filename + " 的 JSON 和已选择的供应商");
    }
  }
}
