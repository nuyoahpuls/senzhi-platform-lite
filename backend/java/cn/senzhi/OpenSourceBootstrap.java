package cn.senzhi;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.jdbc.core.JdbcTemplate;

@Component
class OpenSourceBootstrap implements ApplicationRunner {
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
    Integer admins = db.queryForObject("select count(*) from app_user where role='SUPER'", Integer.class);
    if (admins == 0 && !initialPassword.isBlank()) {
      if (initialPassword.length() < 12 || initialPassword.length() > 128)
        throw new IllegalArgumentException("SENZHI_ADMIN_PASSWORD 需要 12–128 个字符");
      accounts.add("admin", initialPassword, Accounts.secret(), "管理员", "", "SUPER", null);
    }
  }
}
