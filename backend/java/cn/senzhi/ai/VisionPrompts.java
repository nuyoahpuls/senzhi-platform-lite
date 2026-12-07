package cn.senzhi.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/** Candidate names and bounding boxes must be inferred from the image itself. */
public final class VisionPrompts {
  private VisionPrompts() {}

  private static final ObjectMapper JSON = new ObjectMapper();

  private static JsonNode schema(String text) {
    try {
      return JSON.readTree(text);
    } catch (java.io.IOException e) {
      throw new ExceptionInInitializerError(e);
    }
  }

  public static final JsonNode SPECIES =
      schema(
          """
          {
            "type": "object",
            "properties": {
              "evidence": {
                "type": "string"
              },
              "candidates": {
                "type": "array",
                "maxItems": 3,
                "items": {
                  "type": "object",
                  "properties": {
                    "name": {
                      "type": "string"
                    },
                    "latin": {
                      "type": "string"
                    },
                    "confidence": {
                      "type": "integer",
                      "minimum": 0,
                      "maximum": 100
                    }
                  },
                  "required": [
                    "name",
                    "latin",
                    "confidence"
                  ]
                }
              }
            },
            "required": [
              "evidence",
              "candidates"
            ]
          }
          """);
  public static final JsonNode COUNT =
      schema(
          """
          {
            "type": "object",
            "properties": {
              "evidence": {
                "type": "string"
              },
              "boxes": {
                "type": "array",
                "maxItems": 100,
                "items": {
                  "type": "array",
                  "minItems": 4,
                  "maxItems": 4,
                  "items": {
                    "type": "integer",
                    "minimum": 0,
                    "maximum": 1000
                  }
                }
              }
            },
            "required": [
              "evidence",
              "boxes"
            ]
          }
          """);

  public static String species(String group) {
    return "仔细看照片，只识别其中最明显的"
        + group
        + "。用简体中文在 evidence 描述最多两项确实可见的鉴别特征或不确定原因，限60字。"
        + "candidates 按可能性列至多3个有依据的物种，name 写中文名，latin 写拉丁二名，confidence 是你根据画面作出的0至100的主观判断。"
        + "若没有这类生物、照片空白、证据只能到科属或不能辨认，请返回空数组并说明。避免随意凑候选。只输出指定 JSON。";
  }

  public static final String ANIMALS =
      "只框出图中清晰可见的每一只动物，每只一个紧贴其轮廓的矩形。忽略人、设备、树木、阴影及无法区分的背景。"
          + "boxes 每项按 [左,上,右,下] 排列，坐标为相对于全图的 0 至 1000 整数，最多100框。没有清晰的动物就返回空数组。"
          + "evidence 用简体中文简述观察到的对象和遮挡，不超过50字。只输出指定 JSON。";
}
