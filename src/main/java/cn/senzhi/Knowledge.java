package cn.senzhi;

import cn.senzhi.ai.OllamaClient;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class Knowledge {
  private static final org.slf4j.Logger LOG = org.slf4j.LoggerFactory.getLogger(Knowledge.class);
  final Store st;
  private final ConversationService conversations;
  private final RecognitionGateway model;
  private final VisualRecognition vision;
  private final TransactionTemplate transactions;

  Knowledge(
      Store st,
      ConversationService conversations,
      RecognitionGateway model,
      VisualRecognition vision,
      TransactionTemplate transactions) {
    this.st = st;
    this.conversations = conversations;
    this.model = model;
    this.vision = vision;
    this.transactions = transactions;
  }

  boolean enabled(String name) {
    return st
        .db()
        .queryForList("select setting_value from app_setting where name=?", String.class, name)
        .stream()
        .noneMatch("false"::equals);
  }

  @Tracked
  public Item ask(Actor actor, Values input) {
    actor.requireLogin();
    if (!enabled("chatEnabled")) throw Problem.conflict("管理员已暂停本地问答服务");
    return conversations.ask(actor, input);
  }

  Values history(Actor actor, String query, int page) {
    actor.requireLogin();
    Problem.check(query.length() <= 200 && page >= 1 && page <= 100000, "会话查询范围无效");
    String scope =
        " from item s where s.kind='session' and s.owner_id=? and not s.deleted and"
            + " (locate(lower(?),lower(s.title))>0 or exists (select 1 from item m where m.parent_id=s.id"
            + " and m.kind='message' and m.category='用户' and not m.deleted and locate(lower(?),lower(m.body))>0))";
    Long total =
        st.db().queryForObject("select count(*)" + scope, Long.class, actor.id(), query.strip(), query.strip());
    var rows =
        st.db()
            .queryForList(
                "select s.id,s.title,(select count(*) from item m where m.parent_id=s.id and"
                    + " m.kind='message' and not m.deleted) messages, coalesce((select"
                    + " max(m.created_at) from item m where m.parent_id=s.id and m.kind='message'"
                    + " and not m.deleted),s.created_at) last_at"
                    + scope
                    + " order by last_at desc,s.id desc limit 20 offset ?",
                actor.id(),
                query.strip(),
                query.strip(),
                (page - 1) * 20);
    return Values.of("rows", rows, "total", total, "page", page);
  }

  @Tracked
  public Item identify(Actor actor, Values input) {
    actor.requireLogin();
    String mode = input.need("category", 30);
    boolean canUseVision = Set.of("动物识别", "植物识别", "无人机目标计数").contains(mode);
    Problem.check(canUseVision || Set.of("动物个体比对", "声音辨识").contains(mode), "未知识别方式");
    String engine =
        input.str("engine").isEmpty() ? (canUseVision ? "vision" : "model") : input.str("engine");
    Problem.check(
        engine.equals("vision") && canUseVision || engine.equals("model") && !mode.equals("无人机目标计数"),
        "此任务不支持所选识别方式");
    Problem.check(!input.flag("testFailure") || engine.equals("demo"), "请先选择模拟识别，再测试超时");
    long file = input.requireId("assetId");
    st.validateFile(actor, file);
    String mime = st.db().queryForObject("select mime from asset where id=?", String.class, file);
    Problem.check(
        mime != null
            && (mode.equals("声音辨识") ? mime.startsWith("audio/") : mime.startsWith("image/")),
        "文件类型与任务不符");
    Values details = Values.of("mode", mode, "source", "识别服务");
    Item task =
        transactions.execute(
            tx -> {
              Item row = st.row(actor, "identify", mode, "待处理");
              row.assetId = file;
              row.category = mode;
              row.details(details);
              st.create(row);
              st.state(actor, row, "处理中", "");
              return row;
            });
    try {
      if (!enabled("identifyEnabled")) throw Problem.conflict("管理端已暂停识别服务");
      if (engine.equals("vision"))
        details.putAll(vision.recognize(mode, vision.pixels(actor, file)));
      else details.putAll(model.predict(actor, file, mode));
      if (!details.flag("needsReview")
          && details.get("candidates") instanceof List<?> rows
          && !rows.isEmpty()) task.speciesId = ((Values) rows.get(0)).id("id");
      else if (details.id("speciesId") != null) task.speciesId = details.id("speciesId");
    } catch (Problem | OllamaClient.Failure error) {
      details.put("error", error.getMessage());
    } catch (RuntimeException error) {
      LOG.error("Recognition task {} failed during inference", task.id, error);
      details.put("error", "识别过程意外中断，可重试本次任务");
    }
    details.put("finishedAt", java.time.LocalDateTime.now().toString());
    task.details(details);
    return transactions.execute(
        tx -> {
          if (details.containsKey("error")) st.state(actor, task, "失败", details.str("error"));
          else {
            st.state(actor, task, "成功", details.str("source"));
            DomainLinks.candidates(st, task);
          }
          return task;
        });
  }
}
