package cn.senzhi;

import java.util.*;

final class AtlasEnrichment {
  private AtlasEnrichment() {}

  static void afterArchive(Store st, long reference) {
    var removed =
        st.db()
            .queryForMap(
                "select species_id,vernacular from species_reference where id=?", reference);
    long id = ((Number) removed.get("species_id")).longValue();
    refreshCoverage(st, id);
    String old = Objects.toString(removed.get("vernacular"), "");
    if (old.isBlank()) return;
    var names =
        st.db()
            .queryForList(
                "select vernacular from species_reference where species_id=? and not archived and"
                    + " vernacular<>'' order by case profile_code when 'parks' then 0 else 1"
                    + " end,id",
                String.class,
                id);
    st.db()
        .update(
            "update directory_entry set alternate_names=? where id=?",
            String.join(" / ", new LinkedHashSet<>(names)),
            id);
    var entry =
        st.db().queryForMap("select label,latin,catalog_label from directory_entry where id=?", id);
    if (Objects.equals(entry.get("label"), old)
        && Objects.equals(entry.get("latin"), entry.get("catalog_label"))) {
      String replacement = names.isEmpty() ? entry.get("latin").toString() : names.get(0);
      st.db().update("update directory_entry set label=? where id=?", replacement, id);
      st.db().update("update item set title=? where id=? and title=?", replacement, id, old);
    }
  }

  static void refreshCoverage(Store st, long id) {
    Item r = st.mapper().one(id);
    if (r == null || !"species".equals(r.kind)) return;
    var flags =
        st.db()
            .queryForMap(
                """
select bool_or(summary<>'') intro,bool_or(coalesce(habitat,'')<>'') habitat,
bool_or(coalesce(morphology,'')<>'') morph from species_reference where species_id=? and not archived
and (profile_code is not null or resource_type='物种介绍')
""",
                id);
    st.db()
        .update(
            "update directory_entry set has_intro=?,has_habitat=?,has_morphology=? where id=?",
            !Objects.toString(r.body, "").isBlank() || Boolean.TRUE.equals(flags.get("intro")),
            !r.getDetails().str("habitat").isBlank() || Boolean.TRUE.equals(flags.get("habitat")),
            !r.getDetails().str("traits").isBlank() || Boolean.TRUE.equals(flags.get("morph")),
            id);
  }
}
