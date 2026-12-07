package cn.senzhi;

import java.io.*;
import java.util.*;
import java.nio.file.Files;
import java.nio.file.Path;
import org.springframework.stereotype.Service;

@Service
class KnowledgeSearch {
  final Store st;
  final Map<Integer, float[]> vectors = new HashMap<>();
  int dimensions;

  KnowledgeSearch(Store st) throws IOException {
    this.st = st;
    Path file = Path.of("database/retrieval-vectors.bin");
    if (!Files.isRegularFile(file)) return;
    try (DataInputStream in =
        new DataInputStream(
            new BufferedInputStream(
                Files.newInputStream(file)))) {
      if (in.readInt() != 0x535a5631) throw new IOException("检索权重格式错误");
      dimensions = in.readInt();
      int count = in.readInt();
      for (int i = 0; i < count; i++) {
        int ch = in.readInt();
        float[] vec = new float[dimensions];
        for (int k = 0; k < dimensions; k++) vec[k] = in.readFloat();
        vectors.put(ch, vec);
      }
    }
  }

  float[] encode(String text) {
    float[] out = new float[dimensions];
    text.codePoints()
        .distinct()
        .forEach(
            c -> {
              float[] v = vectors.get(c);
              if (v != null) for (int i = 0; i < out.length; i++) out[i] += v[i];
            });
    double norm = 0;
    for (float x : out) norm += x * x;
    if (norm > 0) {
      double length = Math.sqrt(norm);
      for (int i = 0; i < out.length; i++) out[i] /= length;
    }
    return out;
  }

  double similarity(float[] a, float[] b) {
    double s = 0;
    for (int i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  }

  record Result(Item entry, String body, String method) {
    static Result empty() {
      return new Result(null, null, "知识范围提示");
    }
  }

  Result species(Actor actor, long id, String focus) {
    var visible =
        st.mapper().list(actor, Values.of("id", id, "kind", "species", "publicOnly", true), 1, 0);
    if (visible.isEmpty()) return Result.empty();
    Item match = visible.get(0);
    Values details = match.getDetails();
    boolean habitat = focus.contains("habitat") || focus.matches("(?s).*(生境|栖息|栖地|环境|分布|生活在哪).*");
    boolean morphology =
        focus.contains("morphology") || focus.matches("(?s).*(形态|特征|长相|外观|叶|羽色).*");
    var excerpts = new ArrayList<String>();
    if (habitat) excerpts.add("生境：" + field(match, details, "habitat"));
    if (morphology) excerpts.add("形态：" + field(match, details, "morphology"));
    if (excerpts.isEmpty()) excerpts.add(field(match, details, "summary"));
    return new Result(
        match,
        match.title + "（" + details.str("latin") + "）。" + String.join("\n", excerpts),
        "图鉴条目检索");
  }

  private String field(Item match, Values details, String key) {
    String editorial =
        switch (key) {
          case "habitat" -> details.str("habitat");
          case "morphology" -> details.str("traits");
          default -> Objects.toString(match.body, "");
        };
    if (!editorial.isBlank()) return editorial;
    // Callers supply only the three literal column names above.
    var facts =
        st.db()
            .queryForList(
                "select "
                    + key
                    + " fact,name from species_reference where species_id=? and not archived"
                    + " and (profile_code is not null or resource_type='物种介绍') and "
                    + key
                    + "<>'' order by case profile_code when 'parks' then 0 when 'wiki' then 1 else"
                    + " 2 end,id limit 1",
                match.id);
    if (facts.isEmpty()) return "图鉴暂缺这一栏可核实的资料。";
    return facts.get(0).get("fact") + "（资料来源：" + facts.get(0).get("name") + "）";
  }

  Result guide(Actor a, String q) {
    Item match = null;
    String response = null;
    double best = 0;
    String method = "知识范围提示";
    float[] query = encode(q);
    for (Item k : st.all(a, "article")) {
      if (!k.publicView || !"问答指南".equals(k.category)) continue;
      Values meta = k.getDetails();
      String[] terms = meta.str("keywords").split("、");
      int hits = 0;
      for (String term : terms) if (!term.isBlank() && q.contains(term)) hits++;
      if (hits == 0) continue;
      double score = hits + similarity(query, encode(k.title + meta.str("keywords"))) * 0.45;
      if (score > best) {
        best = score;
        match = k;
        response = k.body;
        method = vectors.isEmpty() ? "指南关键词检索" : "关键词与离线词向量检索";
      }
    }
    return new Result(match, response, method);
  }
}
