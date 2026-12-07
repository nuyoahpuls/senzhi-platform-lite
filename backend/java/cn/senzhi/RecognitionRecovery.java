package cn.senzhi;

import java.time.LocalDateTime;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * The embedded database belongs to one application instance. In-flight calls ended with its JVM.
 */
@Component
@Order(23)
class RecognitionRecovery implements ApplicationRunner {
  private final Store store;

  RecognitionRecovery(Store store) {
    this.store = store;
  }

  @Override
  @Transactional
  public void run(ApplicationArguments args) {
    var interrupted =
        store
            .db()
            .queryForList(
                "select id from item where kind='identify' and state in ('待处理','处理中') and not"
                    + " deleted",
                Long.class);
    for (long id : interrupted) {
      Item row = store.locked(id);
      var details = row.getDetails();
      String reason = "服务重启中断了上次识别，请重新提交";
      details.put("error", reason);
      details.put("finishedAt", LocalDateTime.now().toString());
      row.details(details);
      store.state(new Actor(0, "", "系统", "SYSTEM", null, ""), row, "失败", reason);
    }
  }
}
