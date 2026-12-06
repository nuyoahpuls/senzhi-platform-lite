package cn.senzhi;

import java.util.*;

final class KnowledgeEvidence {
  private KnowledgeEvidence() {}

  static String snapshot(Item row) {
    Values d = row.getDetails();
    d.put("title", row.title);
    d.put("body", row.body);
    return d.json();
  }

  static void changed(Store st, Item r, Actor a, String before) {
    String after = snapshot(r);
    if (!after.equals(before))
      st.db()
          .update(
              "insert into knowledge_version(species_id,actor_id,before_json,after_json)"
                  + " values(?,?,?,?)",
              r.id,
              a.id(),
              before,
              after);
  }

  static Values read(Store st, long id) {
    List<Values> revisions = new ArrayList<>();
    for (var r :
        st.db()
            .queryForList(
                "select v.id,u.name,v.created_at,v.before_json,v.after_json from knowledge_version"
                    + " v join app_user u on u.id=v.actor_id where v.species_id=? order by v.id"
                    + " desc limit 30",
                id)) {
      Values before = Values.parse(r.get("before_json").toString()),
          after = Values.parse(r.get("after_json").toString());
      var changed = new ArrayList<Values>();
      for (String k :
          List.of("title", "latin", "body", "habitat", "traits", "expertNote", "source", "rank"))
        if (!before.str(k).equals(after.str(k)))
          changed.add(Values.of("field", k, "before", before.str(k), "after", after.str(k)));
      revisions.add(
          Values.of(
              "id",
              r.get("id"),
              "actor",
              r.get("name"),
              "time",
              r.get("created_at"),
              "changes",
              changed));
    }
    var season =
        new ArrayList<Map<String, Object>>(
            st.db()
                .queryForList(
                    "select month(observed) m,phase,count(*) n from seasonal_fact where"
                        + " species_id=? group by month(observed),phase order by m,phase",
                    id));
    for (Item obs :
        st.mapper()
            .list(
                Actor.guest(),
                Values.of("kind", "observation", "speciesId", id, "publicOnly", true),
                10000,
                0)) {
      Values detail = obs.getDetails();
      if (!obs.state.equals("已通过")
          || detail.str("phenophase").isEmpty()
          || detail.str("date").length() < 10) continue;
      season.add(
          Values.of(
              "m",
              java.time.LocalDate.parse(detail.str("date")).getMonthValue(),
              "phase",
              detail.str("phenophase"),
              "n",
              1));
    }
    return Values.of(
        "revisions",
        revisions,
        "months",
        season,
        "sources",
        st.db()
            .queryForList(
                "select observed,phase,source,observer,license from seasonal_fact where"
                    + " species_id=? order by observed desc limit 12",
                id));
  }
}
