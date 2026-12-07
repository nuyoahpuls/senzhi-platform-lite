package cn.senzhi;

public record Actor(long id, String login, String name, String role, Long unitId, String email) {
  static Actor guest() {
    return new Actor(0, "", "游客", "GUEST", null, "");
  }

  boolean is(String... roles) {
    for (String r : roles) if (role.equals(r)) return true;
    return false;
  }

  boolean admin() {
    return is("SUPER", "ADMIN");
  }

  boolean signedIn() {
    return id > 0;
  }

  void requireLogin() {
    if (!signedIn()) throw Problem.unauthorized();
  }

  void require(String... roles) {
    requireLogin();
    if (!is(roles)) throw Problem.forbidden();
  }
}
