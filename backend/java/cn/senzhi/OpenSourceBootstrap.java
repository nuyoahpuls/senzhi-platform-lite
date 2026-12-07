package cn.senzhi;

import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 启动初始化：写入默认系统设置、按需创建初始管理员，并将预置演示账号升级为加盐 SHA-256 摘要。
 */
@Component
class OpenSourceBootstrap implements ApplicationRunner {
  private record DemoAccount(String login, String password, String recovery) {}

  private static final List<DemoAccount> DEMO_ACCOUNTS = List.of(
      new DemoAccount("supervisor", "Demo-2urjSVz0vv_oYQ", "0TkGYtSECStfRdvmj3mK"),
      new DemoAccount("visitor01", "Demo-Wptd6xqAHTuoBg", "MgAlT9PS0eDoGzvxQHhu"),
      new DemoAccount("expert01", "Demo-jDk9LCogZ_cmcw", "4gyMccsQQudS4BXpz9Xh"),
      new DemoAccount("admin01", "Demo-bgSDyA3ntmGdOg", "nvAZt9aK6oFQjBnMScgT"),
      new DemoAccount("manager01", "Demo-TCz1MQp3CUaWrg", "uzY5iOjXrnUz38rwM3-X"),
      new DemoAccount("worker01", "Demo-rDOAIvmQDzrB-w", "XU_3CgTPDazkGSiMqdoZ"),
      new DemoAccount("manager02", "Demo-iQhqLkPAy5GRRQ", "s6a3ie9ZzydSasZTbdy_"),
      new DemoAccount("worker02", "Demo-dpB9oqtdL8vX2g", "kpWVHW_wfSzFTNvmnxYu"));

  private final Accounts accounts;
  private final JdbcTemplate db;
  private final String initialPassword;

  OpenSourceBootstrap(Accounts accounts, JdbcTemplate db, @Value("${SENZHI_ADMIN_PASSWORD:}") String initialPassword) {
    this.accounts = accounts;
    this.db = db;
    this.initialPassword = initialPassword;
  }

  @Override
  @Transactional
  public void run(ApplicationArguments args) {
    db.update("merge into app_setting(name,setting_value) key(name) values('roles','permissions')");
    db.update("merge into app_setting(name,setting_value) key(name) values('catalogImport','catalog')");

    // 将旧库中 PBKDF2 格式的演示账号平滑升级为加盐 SHA-256（仅首次执行）
    for (DemoAccount demo : DEMO_ACCOUNTS) {
      var rows = db.queryForList("select password_hash from app_user where login=?", String.class, demo.login());
      if (rows.isEmpty()) continue;
      String stored = rows.get(0);
      int dot = stored == null ? -1 : stored.indexOf('.');
      boolean isSha256 = dot > 0 && stored.substring(dot + 1).matches("[0-9a-f]{64}");
      if (!isSha256) {
        db.update(
            "update app_user set password_hash=?, recovery_hash=? where login=?",
            Accounts.hash(demo.password()),
            Accounts.hash(demo.recovery()),
            demo.login());
      }
    }

    Integer admins = db.queryForObject("select count(*) from app_user where role='SUPER'", Integer.class);
    if (admins == 0 && !initialPassword.isBlank()) {
      if (initialPassword.length() < 12 || initialPassword.length() > 128)
        throw new IllegalArgumentException("SENZHI_ADMIN_PASSWORD 需要 12–128 个字符");
      accounts.add("admin", initialPassword, Accounts.secret(), "管理员", "", "SUPER", null);
    }
  }
}
