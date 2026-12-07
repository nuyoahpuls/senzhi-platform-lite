package cn.senzhi;

import java.nio.charset.StandardCharsets;
import java.util.*;
import org.locationtech.jts.geom.Polygon;
import org.springframework.http.HttpStatus;

/** A confirmation identifies this geometry and the overlapping revisions shown to the manager. */
final class ZoneOverlap extends Problem {
  final List<String> names;
  final String confirmation;

  ZoneOverlap(List<String> names, String confirmation) {
    super(HttpStatus.CONFLICT, "新边界与已有分区重叠，请核对并确认");
    this.names = List.copyOf(names);
    this.confirmation = confirmation;
  }

  static List<String> confirm(Store st, Item parent, Item zone, Polygon proposed, String token) {
    var siblings =
        st.db()
            .queryForList(
                "select id,title,version,cast(attrs as varchar) attrs from item where kind='zone'"
                    + " and not deleted and area_id=? order by id",
                parent.id);
    var names = new ArrayList<String>();
    var signature =
        new StringBuilder()
            .append(parent.id)
            .append('/')
            .append(parent.version)
            .append('/')
            .append(zone.id)
            .append('/')
            .append(proposed.norm().toText());
    for (var sibling : siblings) {
      if (Objects.equals(sibling.get("id"), zone.id)) continue;
      Polygon geometry = Geo.polygon(Values.parse((String) sibling.get("attrs")).get("boundary"));
      if (!proposed.relate(geometry, "2********")) continue;
      names.add(sibling.get("title") + " (#" + sibling.get("id") + ")");
      signature.append('/').append(sibling.get("id")).append(':').append(sibling.get("version"));
    }
    if (!names.isEmpty()) {
      String expected =
          UUID.nameUUIDFromBytes(signature.toString().getBytes(StandardCharsets.UTF_8)).toString();
      if (!expected.equals(token)) throw new ZoneOverlap(names, expected);
    }
    return names;
  }
}
