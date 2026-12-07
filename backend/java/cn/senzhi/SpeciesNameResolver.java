package cn.senzhi;

import java.util.Objects;
import org.springframework.stereotype.Service;

/** Reconcile a visual hypothesis with published course taxonomy before assigning a species ID. */
@Service
final class SpeciesNameResolver {
  private final Store store;

  SpeciesNameResolver(Store store) {
    this.store = store;
  }

  Values resolve(String group, String name, String latin, double score) {
    var result = Values.of("id", null, "name", name, "latin", latin, "score", score);
    var byName = uniqueMatch(group, "d.label=?", name);
    if (byName != null && (latin.isBlank() || byName.latin().equalsIgnoreCase(latin))) {
      if (latin.isBlank()) result.put("catalogNote", "学名取自按中文名匹配的图鉴。");
      return link(result, byName);
    }
    var byLatin = latin.isBlank() ? null : uniqueMatch(group, "lower(d.latin)=lower(?)", latin);
    if (byName != null && !byName.latin().isBlank()) {
      result.put("latin", "");
      result.put("modelLatin", latin);
      result.put("catalogReferenceId", byName.id());
      result.put(
          "catalogNote",
          "模型给出的学名为 " + latin + "，图鉴中“" + name + "”的学名为 " + byName.latin() + "。本次物种待复核。");
      if (byLatin != null) {
        result.put("otherReferenceId", byLatin.id());
        result.put("otherReferenceName", byLatin.name());
      }
      return result;
    }
    if (byLatin != null) {
      if (!byLatin.name().equals(name))
        result.put("catalogNote", "按学名匹配图鉴，模型使用的中文名为“" + name + "”。");
      return link(result, byLatin);
    }
    result.put("catalogNote", "该候选尚未匹配到唯一的图鉴条目。");
    return result;
  }

  private static Values link(Values result, CatalogName match) {
    result.put("id", match.id());
    result.put("name", match.name());
    result.put("latin", match.latin());
    return result;
  }

  private record CatalogName(long id, String name, String latin) {}

  private CatalogName uniqueMatch(String group, String predicate, String term) {
    var matches =
        store
            .db()
            .query(
                "select d.id,d.label,d.latin from directory_entry d join item i on i.id=d.id"
                    + " where d.tax_rank='种' and i.public_view and not i.deleted"
                    + " and (?='动植物' or i.category=?) and "
                    + predicate
                    + " order by d.id limit 2",
                (rs, i) ->
                    new CatalogName(
                        rs.getLong(1), rs.getString(2), Objects.toString(rs.getString(3), "")),
                group,
                group,
                term);
    return matches.size() == 1 ? matches.get(0) : null;
  }
}
