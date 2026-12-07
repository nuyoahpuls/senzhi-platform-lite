package cn.senzhi;

import java.util.*;
import org.locationtech.jts.geom.Polygon;
import org.springframework.http.HttpStatus;

/**
 * 分区重叠检测异常与核对工具：当新建或修改的分区与同作业区下已有分区存在面积重叠时，
 * 抛出 409 冲突提示前端弹窗确认。
 */
final class ZoneOverlap extends Problem {
  final List<String> names;

  ZoneOverlap(List<String> names) {
    super(HttpStatus.CONFLICT, "新边界与已有分区重叠，请核对并确认");
    this.names = List.copyOf(names);
  }

  /** 检查拟保存的分区是否与同作业区其他分区面积重叠；未确认时抛出 ZoneOverlap。 */
  static List<String> confirm(
      Store st, Item parent, Item zone, Polygon proposed, boolean confirmed) {
    var siblings = st.db().queryForList(
        "select id,title,cast(attrs as varchar) attrs from item where kind='zone'"
            + " and not deleted and area_id=? order by id",
        parent.id);
    var names = new ArrayList<String>();
    for (var sibling : siblings) {
      if (Objects.equals(sibling.get("id"), zone.id)) continue;
      Polygon geometry = Geo.polygon(Values.parse((String) sibling.get("attrs")).get("boundary"));
      if (proposed.relate(geometry, "2********")) {
        names.add(sibling.get("title") + " (#" + sibling.get("id") + ")");
      }
    }
    if (!names.isEmpty() && !confirmed) throw new ZoneOverlap(names);
    return names;
  }
}
