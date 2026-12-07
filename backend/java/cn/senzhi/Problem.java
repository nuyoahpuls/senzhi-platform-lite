package cn.senzhi;

import org.springframework.http.HttpStatus;

public class Problem extends RuntimeException {
  final HttpStatus status;

  Problem(HttpStatus status, String message) {
    super(message);
    this.status = status;
  }

  static Problem bad(String m) {
    return new Problem(HttpStatus.BAD_REQUEST, m);
  }

  static Problem missing() {
    return new Problem(HttpStatus.NOT_FOUND, "记录不存在或已归档");
  }

  static Problem conflict(String m) {
    return new Problem(HttpStatus.CONFLICT, m);
  }

  static Problem unauthorized() {
    return new Problem(HttpStatus.UNAUTHORIZED, "请先登录或重新登录");
  }

  static Problem forbidden() {
    return new Problem(HttpStatus.FORBIDDEN, "当前身份没有此操作权限");
  }

  static void check(boolean ok, String m) {
    if (!ok) throw bad(m);
  }
}
