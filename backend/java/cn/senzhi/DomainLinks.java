package cn.senzhi;

import java.util.*;

final class DomainLinks {
  private DomainLinks() {}

  static void relation(Store st, Item row) {
    Values detail = row.getDetails();
    String target = detail.str("target").isEmpty() ? row.title : detail.str("target");
    Problem.check(
        row.speciesId != null && !target.isBlank() && target.length() <= 300, "知识关系需要物种与目标实体");
    var db = st.db();
    db.update(
        "merge into knowledge_entity(entity_type,name,description,source) key(entity_type,name)"
            + " values(?,?,?,?)",
        row.category,
        target,
        row.category.equals("栖息生境") ? target : row.body,
        detail.text("source", 1400));
    Long entity =
        db.queryForObject(
            "select id from knowledge_entity where entity_type=? and name=?",
            Long.class,
            row.category,
            target);
    db.update(
        "merge into knowledge_link(relation_id,species_id,entity_id) key(relation_id)"
            + " values(?,?,?)",
        row.id,
        row.speciesId,
        entity);
  }

  static void candidates(Store st, Item row) {
    Object data = row.getDetails().get("candidates");
    if (!(data instanceof List<?> list)) return;
    int rank = 0;
    for (Object candidate : list) {
      Values v = Values.parse(Values.JSON.valueToTree(candidate).toString());
      rank++;
      if (v.id("id") == null) continue;
      st.db()
          .update(
              "merge into identify_candidate(task_id,rank_no,species_id,score) key(task_id,rank_no)"
                  + " values(?,?,?,?)",
              row.id,
              rank,
              v.requireId("id"),
              v.number("score"));
    }
  }

  static void reference(Store st, Item answer) {
    Values v = answer.getDetails();
    if (!"回答".equals(answer.category) || v.id("referenceId") == null) return;
    var ids = new LinkedHashSet<Long>();
    ids.add(v.requireId("referenceId"));
    if (v.get("references") instanceof List<?> refs)
      for (Object ref : refs)
        if (ref instanceof Map<?, ?> map && map.get("id") instanceof Number n)
          ids.add(n.longValue());
    for (long id : ids)
      st.db()
          .update(
              "merge into answer_reference(message_id,target_id,explanation)"
                  + " key(message_id,target_id) values(?,?,?)",
              answer.id,
              id,
              v.text("mode", 500));
  }

  static Values neighbors(Store st, Actor a, long id) {
    Item edge = st.visible(a, id, "relation");
    var entity =
        st.db()
            .queryForMap(
                "select e.id,e.entity_type,e.name,e.description,e.source from knowledge_link l join"
                    + " knowledge_entity e on e.id=l.entity_id where l.relation_id=?",
                id);
    List<String> terms =
        "栖息生境".equals(edge.category)
            ? List.of("湿地", "林缘", "林地", "池塘", "溪流", "河流", "湖泊", "草地", "水域", "灌丛", "公园", "山地", "校园")
                .stream()
                .filter(edge.title::contains)
                .toList()
            : List.of();
    var args = new ArrayList<Object>();
    args.add(edge.speciesId);
    args.add(entity.get("id"));
    String match = "l.entity_id=?";
    if (!terms.isEmpty()) {
      match +=
          " or (e.entity_type='栖息生境' and ("
              + String.join(" or ", Collections.nCopies(terms.size(), "locate(?,e.name)>0"))
              + "))";
      args.addAll(terms);
    }
    var peers =
        st.db()
            .queryForList(
                "select distinct s.id,s.title from knowledge_link l join knowledge_entity e on"
                    + " e.id=l.entity_id join item r on r.id=l.relation_id join item s on"
                    + " s.id=l.species_id where not r.deleted and r.public_view and not s.deleted"
                    + " and s.public_view and s.id<>? and ("
                    + match
                    + ") order by s.title limit 30",
                args.toArray());
    return Values.of("entity", entity, "terms", terms, "species", peers);
  }
}
