package cn.senzhi;

import java.util.*;

final class BirdRecordings {
  private BirdRecordings() {}

  static final String PUBLIC_SAMPLES =
      """
from bird_recording b join item p on p.id=b.sample_id and p.species_id=b.species_id and p.asset_id=b.asset_id
join local_media lm on lm.asset_id=b.asset_id
where b.active and p.public_view and not p.deleted
""";

  static List<Map<String, Object>> forSpecies(Store st, long species) {
    return st.db()
        .queryForList(
            """
select b.source_code,b.asset_id,b.sample_id,b.license_name,b.license_url,b.behavior,b.country,b.recorded_on,
       b.matched_latin,b.taxonomy_url,a.credit,a.source_url
from bird_recording b join item p on p.id=b.sample_id and p.species_id=b.species_id and p.asset_id=b.asset_id
join asset a on a.id=b.asset_id join local_media lm on lm.asset_id=a.id where b.species_id=? and b.active and p.public_view and not p.deleted
order by b.source_code
""",
            species);
  }

  static List<SpecimenModel.Example> training(Store st) {
    return st.db()
        .query(
            """
select b.species_id, s.title, b.feature
from bird_recording b join item p on p.id=b.sample_id and p.species_id=b.species_id and p.asset_id=b.asset_id
join item s on s.id=b.species_id
where b.active and p.public_view and not p.deleted and s.public_view and not s.deleted
""",
            (rs, row) ->
                new SpecimenModel.Example(
                    rs.getLong(1),
                    rs.getString(2),
                    Arrays.stream(rs.getString(3).split(","))
                        .mapToDouble(Double::parseDouble)
                        .toArray()));
  }

  static String coverageCsv(Store st) {
    var totals = new HashMap<Long, Integer>();
    var providers = new HashMap<Long, List<String>>();
    st.db()
        .query(
            "select b.species_id,left(b.source_code,2),count(*) "
                + PUBLIC_SAMPLES
                + " group by b.species_id,left(b.source_code,2) order by 1,2",
            rs -> {
              long species = rs.getLong(1);
              totals.merge(species, rs.getInt(3), Integer::sum);
              String name =
                  switch (rs.getString(2)) {
                    case "XC" -> "Xeno-canto";
                    case "IN" -> "iNaturalist";
                    case "WM" -> "Wikimedia Commons";
                    default -> "GBIF 馆藏";
                  };
              providers.computeIfAbsent(species, ignored -> new ArrayList<>()).add(name);
            });
    StringBuilder out = new StringBuilder("\uFEFF图鉴物种编号,中文名,学名,真实录音数,录音来源,状态\r\n");
    st.db()
        .query(
            """
            select d.id,d.label,d.latin from directory_entry d join item s on s.id=d.id
            where d.tax_rank='种' and not s.deleted and s.public_view and d.lineage like
            (select concat(lineage,'%') from directory_entry where tax_rank='纲' and latin='Aves')
            order by d.id
            """,
            rs -> {
              long sid = rs.getLong(1);
              int count = totals.getOrDefault(sid, 0);
              var fields =
                  List.of(
                      sid,
                      rs.getString(2),
                      rs.getString(3),
                      count,
                      String.join(" / ", providers.getOrDefault(sid, List.of())),
                      count > 0 ? "已收录" : "待补充可核实的公开录音");
              out.append(String.join(",", fields.stream().map(Reports::csv).toList()))
                  .append("\r\n");
            });
    return out.toString();
  }
}
