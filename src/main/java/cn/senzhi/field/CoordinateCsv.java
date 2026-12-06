package cn.senzhi.field;

import java.math.*;
import java.util.*;
import java.util.stream.Collectors;

public final class CoordinateCsv {
  private CoordinateCsv() {}

  public static String decimal(Object coordinate) {
    if (coordinate == null || coordinate.toString().isBlank()) return "";
    return new BigDecimal(coordinate.toString()).setScale(6, RoundingMode.HALF_UP).toPlainString();
  }

  public static String route(Object data) {
    if (!(data instanceof List<?> points)) return "";
    return points.stream()
        .map(
            p -> {
              var xy = (List<?>) p;
              return "[" + decimal(xy.get(0)) + ", " + decimal(xy.get(1)) + "]";
            })
        .collect(Collectors.joining(", ", "[", "]"));
  }
}
