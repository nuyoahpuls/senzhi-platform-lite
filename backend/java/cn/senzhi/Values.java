package cn.senzhi;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;

public class Values extends LinkedHashMap<String, Object> {
  static final ObjectMapper JSON = new ObjectMapper();

  public Values() {}

  public Values(Map<String, ?> m) {
    if (m != null) putAll(m);
  }

  static Values parse(String json) {
    try {
      return JSON.readValue(json, Values.class);
    } catch (Exception e) {
      throw new IllegalArgumentException("无效的数据对象", e);
    }
  }

  String json() {
    try {
      return JSON.writeValueAsString(this);
    } catch (Exception e) {
      throw new IllegalArgumentException(e);
    }
  }

  String str(String key) {
    Object v = get(key);
    return v == null ? "" : v.toString().strip();
  }

  String text(String key, int limit) {
    String v = str(key);
    Problem.check(v.length() <= limit, key + " 长度超出限制");
    return v;
  }

  String need(String key, int limit) {
    String v = text(key, limit);
    Problem.check(!v.isBlank(), "请填写 " + key);
    return v;
  }

  Long id(String key) {
    String s = str(key);
    if (s.isBlank()) return null;
    try {
      long n = Long.parseLong(s);
      if (n < 1) throw new NumberFormatException();
      return n;
    } catch (NumberFormatException e) {
      throw Problem.bad("无效编号 " + key);
    }
  }

  long requireId(String key) {
    Long n = id(key);
    if (n == null) throw Problem.bad("请选择 " + key);
    return n;
  }

  double number(String k) {
    try {
      double n = Double.parseDouble(str(k));
      if (!Double.isFinite(n)) throw new NumberFormatException();
      return n;
    } catch (NumberFormatException e) {
      throw Problem.bad("无效数值 " + k);
    }
  }

  int integer(String k, int fallback, int min, int max) {
    if (str(k).isBlank()) return fallback;
    try {
      int n = Integer.parseInt(str(k));
      Problem.check(n >= min && n <= max, k + " 超出范围");
      return n;
    } catch (NumberFormatException e) {
      throw Problem.bad("无效整数 " + k);
    }
  }

  boolean flag(String k) {
    return Boolean.TRUE.equals(get(k)) || "true".equals(str(k));
  }

  List<Long> ids(String k) {
    Object raw = get(k);
    if (!(raw instanceof List<?> l)) return List.of();
    Problem.check(l.size() <= 100, "选择数量过多");
    List<Long> ids = new ArrayList<>();
    for (Object v : l) {
      try {
        ids.add(Long.valueOf(v.toString()));
      } catch (Exception e) {
        throw Problem.bad("无效的记录编号");
      }
    }
    return ids.stream().distinct().toList();
  }

  Values only(String... keys) {
    Values out = new Values();
    for (String key : keys) if (containsKey(key)) out.put(key, get(key));
    return out;
  }

  static Values of(Object... pairs) {
    Values v = new Values();
    for (int i = 0; i < pairs.length; i += 2) v.put((String) pairs[i], pairs[i + 1]);
    return v;
  }
}
