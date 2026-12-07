package cn.senzhi;

import java.util.*;
import org.locationtech.jts.geom.*;
import org.locationtech.jts.geom.util.AffineTransformation;

/**
 * 无人机往复式（弓字形）航线自动规划算法：
 * ① 经纬度投影到局部平面米制坐标 → ② 遍历航向角旋转多边形 → ③ 按间距切割平行扫描线并弓字形连接 → ④ 选最短航线还原回 WGS84 坐标
 */
final class SurveyRoutes {
  static Values design(Values input) {
    Polygon region = Geo.polygon(input.get("boundary"));
    double spacing = input.number("spacing");
    Problem.check(spacing >= 10 && spacing <= 10000, "样线间距须为 10–10000 米");
    // ① 以多边形质心为原点，将 WGS84 经纬度近似投影到局部平面米制坐标
    Coordinate center = region.getCentroid().getCoordinate();
    double sx = 111320 * Math.cos(Math.toRadians(center.y)), sy = 111320;
    Problem.check(sx > 1000, "极区不适用本地平面样线算法");
    var transform = new AffineTransformation(sx, 0, -center.x * sx, 0, sy, -center.y * sy);
    Geometry inset = transform.transform(region).buffer(-.10);
    Problem.check(inset instanceof Polygon && !inset.isEmpty(), "普查范围太窄或不连通");
    Polygon frame = (Polygon) inset;
    List<Coordinate> best = null;
    double distance = Double.POSITIVE_INFINITY, heading = 0;
    double given = input.str("heading").isBlank() ? 0 : input.number("heading");
    Problem.check(given >= 0 && given < 180, "航向须在 0 至 180 度之间");
    // ② 若开启 optimize，则每隔 10° 尝试 18 个航向角；否则按指定航向生成
    int tries = input.flag("optimize") ? 18 : 1;
    for (int i = 0; i < tries; i++) {
      double angle = tries == 1 ? given : i * 10, rad = Math.toRadians(angle);
      Polygon rotated = (Polygon) AffineTransformation.rotationInstance(rad).transform(frame);
      Geometry roundingTolerance = rotated.buffer(.015);
      var env = rotated.getEnvelopeInternal();
      int count = Math.max(1, (int) Math.ceil(env.getWidth() / spacing));
      if (count > 98) continue;
      List<Coordinate> path = new ArrayList<>();
      // ③ 按样线间距生成竖直平行切割线，求与多边形交线段后按奇偶列交替反转，形成弓字形航线
      for (int col = 0; col < count && path.size() <= 200; col++) {
        double x = env.getMinX() + (col + .5) * env.getWidth() / count;
        Geometry clipped =
            rotated.intersection(
                line(new Coordinate(x, env.getMinY() - 1), new Coordinate(x, env.getMaxY() + 1)));
        List<Coordinate> ends = new ArrayList<>();
        for (int j = 0; j < clipped.getNumGeometries(); j++) {
          Geometry part = clipped.getGeometryN(j);
          if (part instanceof LineString && part.getLength() > 0) {
            var cs = part.getCoordinates();
            ends.add(cs[0]);
            ends.add(cs[cs.length - 1]);
          }
        }
        ends.sort(Comparator.comparingDouble(c -> c.y));
        if (col % 2 == 1) Collections.reverse(ends);
        for (Coordinate p : ends) connect(rotated, roundingTolerance, path, p);
      }
      if (path.size() < 2 || path.size() > 200) continue;
      double len = 0;
      for (int j = 1; j < path.size(); j++) len += path.get(j).distance(path.get(j - 1));
      // ④ 记录总里程最短的方案，并将局部米制坐标还原回 WGS84 经纬度
      if (len < distance) {
        distance = len;
        heading = angle;
        best = new ArrayList<>();
        for (Coordinate c : path) {
          Coordinate v = new Coordinate();
          AffineTransformation.rotationInstance(-rad).transform(c, v);
          best.add(new Coordinate(center.x + v.x / sx, center.y + v.y / sy));
        }
      }
    }
    Problem.check(best != null, "无法在200个顶点内生成样线，请增大间距或调整普查范围");
    Problem.check(
        region.covers(Geo.GF.createLineString(best.toArray(Coordinate[]::new))), "样线越出范围，请调整边界");
    return Values.of(
        "route",
        best.stream().map(c -> List.of(c.x, c.y)).toList(),
        "heading",
        heading,
        "meters",
        Math.round(distance),
        "orientations",
        tries);
  }

  static LineString line(Coordinate a, Coordinate b) {
    return Geo.GF.createLineString(new Coordinate[] {a, b});
  }

  private static void connect(
      Polygon polygon, Geometry permitted, List<Coordinate> path, Coordinate target) {
    if (path.isEmpty() || permitted.covers(line(path.get(path.size() - 1), target))) {
      path.add(target);
      return;
    }
    // Follow the shortest in-polygon connector through visible polygon vertices.
    List<Coordinate> nodes = new ArrayList<>();
    nodes.add(path.get(path.size() - 1));
    nodes.add(target);
    nodes.addAll(Arrays.asList(polygon.getExteriorRing().getCoordinates()));
    int n = nodes.size();
    double[] cost = new double[n];
    Arrays.fill(cost, Double.POSITIVE_INFINITY);
    cost[0] = 0;
    boolean[] used = new boolean[n];
    int[] prev = new int[n];
    Arrays.fill(prev, -1);
    for (int step = 0; step < n; step++) {
      int at = -1;
      for (int i = 0; i < n; i++) if (!used[i] && (at < 0 || cost[i] < cost[at])) at = i;
      if (at < 0 || !Double.isFinite(cost[at]) || at == 1) break;
      used[at] = true;
      for (int i = 0; i < n; i++)
        if (!used[i]) {
          double possible = cost[at] + nodes.get(at).distance(nodes.get(i));
          if (possible < cost[i] && permitted.covers(line(nodes.get(at), nodes.get(i)))) {
            cost[i] = possible;
            prev[i] = at;
          }
        }
    }
    Problem.check(prev[1] >= 0, "样线间无法在普查范围内连通");
    var via = new ArrayList<Coordinate>();
    for (int i = 1; i != 0; i = prev[i]) via.add(nodes.get(i));
    Collections.reverse(via);
    path.addAll(via);
  }
}
