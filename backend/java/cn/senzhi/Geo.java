package cn.senzhi;

import java.util.*;
import org.locationtech.jts.geom.*;
import org.locationtech.jts.operation.valid.IsValidOp;

/** GIS 几何与测距工具：基于 JTS 将多边形/矩形/圆形转为 WGS84 Polygon 并计算点线包含与大圆距离 */
public final class Geo {
  static final GeometryFactory GF = new GeometryFactory(new PrecisionModel(), 4326);

  static double value(Object n) {
    try {
      double x = Double.parseDouble(String.valueOf(n));
      if (Double.isFinite(x)) return x;
    } catch (NumberFormatException ignored) {
    }
    throw Problem.bad("坐标必须是有限数值");
  }

  static Coordinate xy(Object o) {
    if (!(o instanceof List<?> p) || p.size() != 2) throw Problem.bad("每个点须含经度和纬度");
    return xy(value(p.get(0)), value(p.get(1)));
  }

  static Coordinate xy(double lng, double lat) {
    Problem.check(Math.abs(lng) <= 180 && Math.abs(lat) <= 90, "经纬度超出 WGS84 范围");
    return new Coordinate(lng, lat);
  }

  static Polygon polygon(Object raw) {
    if (!(raw instanceof Map<?, ?> m)) throw Problem.bad("请先绘制作业边界");
    Object p = m.get("points");
    List<Coordinate> points = new ArrayList<>();
    String mode = String.valueOf(m.get("type"));
    if (mode.equals("圆形")) {
      Coordinate c = xy(m.get("center"));
      double rad = value(m.get("radius"));
      Problem.check(rad >= 1 && rad <= 100000 && Math.abs(c.y) < 85, "圆形边界半径或纬度不适用");
      for (int i = 0; i < 96; i++) {
        double t = 2 * Math.PI * i / 96;
        points.add(
            xy(
                c.x + Math.cos(t) * rad / (111320 * Math.cos(Math.toRadians(c.y))),
                c.y + Math.sin(t) * rad / 111320));
      }
    } else {
      if (!(p instanceof List<?> list) || list.size() > 200) throw Problem.bad("边界需要 3–200 个顶点");
      for (Object x : list) points.add(xy(x));
      if (mode.equals("矩形") && points.size() == 2) {
        Coordinate a = points.get(0), b = points.get(1);
        points = new ArrayList<>(List.of(a, new Coordinate(b.x, a.y), b, new Coordinate(a.x, b.y)));
      } else Problem.check(mode.equals("多边形") || mode.equals("矩形"), "未知边界类型");
    }
    Problem.check(points.size() >= 3, "至少需要三个边界顶点");
    if (!points.get(0).equals2D(points.get(points.size() - 1))) points.add(points.get(0));
    Problem.check(points.size() >= 4, "边界面积为零");
    Polygon poly = GF.createPolygon(points.toArray(Coordinate[]::new));
    Problem.check(new IsValidOp(poly).isValid() && poly.getArea() > 1e-12, "边界自交或面积为零");
    return poly;
  }

  static boolean covers(Polygon p, Coordinate c) {
    return p.covers(GF.createPoint(c));
  }

  /** 计算两个 WGS84 坐标点之间的地球大圆距离（单位：米） */
  static double distance(Coordinate a, Coordinate b) {
    double x = Math.sin(Math.toRadians(b.y - a.y) / 2), y = Math.sin(Math.toRadians(b.x - a.x) / 2);
    return 6371008.8
        * 2
        * Math.asin(
            Math.sqrt(
                Math.min(
                    1,
                    x * x
                        + Math.cos(Math.toRadians(a.y)) * Math.cos(Math.toRadians(b.y)) * y * y)));
  }

  @SuppressWarnings("unchecked")
  static List<Values> objects(Object o) {
    if (!(o instanceof List<?> l)) return List.of();
    Problem.check(l.size() <= 150, "单次计划点过多");
    List<Values> out = new ArrayList<>();
    for (Object x : l) {
      if (!(x instanceof Map)) throw Problem.bad("点位格式错误");
      out.add(new Values((Map<String, Object>) x));
    }
    return out;
  }
}
