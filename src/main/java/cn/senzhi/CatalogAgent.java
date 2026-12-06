package cn.senzhi;

import cn.senzhi.ai.OllamaClient;
import com.fasterxml.jackson.databind.JsonNode;
import java.io.IOException;
import java.util.*;
import org.springframework.stereotype.Service;

/** Plans up to three public catalog lookups. References always come from the executed lookups. */
@Service
class CatalogAgent {
  private final KnowledgeSearch search;
  private final CatalogSubjects subjects;
  private final OllamaClient models;
  private static final int LIMIT = 3;
  private static final Set<String> FIELDS =
      Set.of("summary", "habitat", "morphology", "habitat+morphology");
  private static final JsonNode PLAN =
      Values.JSON.valueToTree(
          Map.of(
              "type",
              "object",
              "required",
              List.of("queries"),
              "properties",
              Map.of(
                  "queries",
                  Map.of(
                      "type",
                      "array",
                      "maxItems",
                      LIMIT,
                      "items",
                      Map.of(
                          "type",
                          "object",
                          "required",
                          List.of("name", "field"),
                          "properties",
                          Map.of(
                              "name", Map.of("type", "string"),
                              "field", Map.of("type", "string", "enum", FIELDS)))))));

  CatalogAgent(KnowledgeSearch search, CatalogSubjects subjects, OllamaClient models) {
    this.search = search;
    this.subjects = subjects;
    this.models = models;
  }

  record Result(
      List<KnowledgeSearch.Result> sources,
      List<String> steps,
      String planner,
      String clarification) {
    List<Map<String, Object>> references() {
      return sources.stream()
          .map(s -> Map.<String, Object>of("id", s.entry().id, "title", s.entry().title))
          .toList();
    }
  }

  Result run(
      Actor actor,
      String question,
      String visual,
      Long session,
      ChatMemory.Snapshot memory,
      boolean enabled,
      boolean generate,
      boolean usePreviousSubjects) {
    if (!enabled) return new Result(List.of(), List.of(), "", "");
    var steps = new ArrayList<String>();
    var selected =
        subjects.resolve(actor, session, memory.last(), question, visual, usePreviousSubjects);
    if (!selected.clarification().isBlank())
      return new Result(List.of(), List.of("核对本会话的物种引用"), "", selected.clarification());
    var ids = selected.ids();
    if (selected.followed()) steps.add("按本会话已引用物种的顺序解析指代");
    var fields = new LinkedHashMap<Long, String>();
    String planner = "";
    if (generate
        && (ids.size() > 1 || question.matches("(?is).*(比较|对比|差异|异同|区别|分别介绍|compare).*"))) {
      var messages = models.messages();
      models.message(
          messages,
          "system",
          "从本轮问题中提取至多三个明确点名的物种，为每种选择要查询的图鉴字段。"
              + "summary 表示概况，habitat 生境，morphology 形态，habitat+morphology 两项。按提及顺序，无匹配返回空数组。",
          null);
      models.message(messages, "user", question, null);
      try {
        var reply = models.complete(models.textModel, messages, PLAN, 180);
        for (JsonNode query : Values.JSON.readTree(reply.content()).path("queries")) {
          String name = query.path("name").asText("").strip();
          String field = query.path("field").asText("");
          if (name.isEmpty() || name.length() > 100 || !FIELDS.contains(field)) continue;
          if (!question.toLowerCase(Locale.ROOT).contains(name.toLowerCase(Locale.ROOT))) continue;
          Long id = subjects.exact(name);
          if (id != null && ids.contains(id)) fields.put(id, field);
        }
        planner = reply.model();
        steps.add("规划图鉴查询");
      } catch (IOException | OllamaClient.Failure unavailable) {
        steps.add("按问题中的名称和字段直接查图鉴");
      }
    }
    if (ids.size() > LIMIT) steps.add("本轮查阅最先提到的三个物种");
    var hits = new ArrayList<KnowledgeSearch.Result>();
    for (Long id : ids.stream().limit(LIMIT).toList()) {
      var hit = search.species(actor, id, fields.getOrDefault(id, question));
      if (hit.entry() != null) hits.add(hit);
    }
    if (hits.isEmpty() && ids.isEmpty() && !selected.pointer()) {
      var guide = search.guide(actor, question);
      if (guide.entry() != null) hits.add(guide);
    }
    steps.add(
        hits.isEmpty()
            ? "图鉴查询未命中"
            : "查阅图鉴：" + String.join("、", hits.stream().map(h -> h.entry().title).toList()));
    return new Result(List.copyOf(hits), steps, planner, "");
  }
}
