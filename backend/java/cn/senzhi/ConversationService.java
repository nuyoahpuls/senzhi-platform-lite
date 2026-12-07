package cn.senzhi;

import cn.senzhi.ai.AiClient;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 自然问答核心服务：先用简单 SQL 匹配图鉴词条做溯源，再直接将提示词与上下文发给大模型生成回答，最后落库。
 */
@Service
class ConversationService {
  private final Store store;
  private final AiClient ai;
  private final VisualRecognition vision;
  private final TransactionTemplate transactions;

  ConversationService(
      Store store,
      AiClient ai,
      VisualRecognition vision,
      TransactionTemplate transactions) {
    this.store = store;
    this.ai = ai;
    this.vision = vision;
    this.transactions = transactions;
  }

  /**
   * 【对应页面功能】知道问答页发送提问（POST /api/create/message）
   * 【读写数据表】只读 item（species/article/message）、写入 item（session/message）与 answer_reference
   */
  Item ask(Actor actor, Values input) {
    String question = input.need("question", 2200);
    Long sessionId = input.id("sessionId");
    Long assetId = input.id("assetId");
    boolean retrieve = !input.containsKey("retrieve") || input.flag("retrieve");
    boolean generate = !input.containsKey("generate") || input.flag("generate");
    Problem.check(retrieve || generate, "关闭知识检索时请选择生成模型");

    // 1. 简单 SQL 匹配本地图鉴与科普文章，用于回答溯源与参考资料补充
    var references = new ArrayList<Values>();
    var contextDocs = new StringBuilder();
    if (retrieve) {
      var rows = store.db().queryForList(
          """
          select id, kind, title, body, cast(attrs as varchar) attrs
          from item
          where kind in ('species', 'article') and public_view and not deleted
            and (locate(lower(title), lower(?)) > 0 or locate(lower(?), lower(title)) > 0)
          order by case when kind='species' then 0 else 1 end, length(title) desc
          limit 3
          """,
          question, question);
      for (var row : rows) {
        long id = ((Number) row.get("id")).longValue();
        String title = Objects.toString(row.get("title"), "");
        String body = Objects.toString(row.get("body"), "");
        Values attrs = Values.parse(Objects.toString(row.get("attrs"), "{}"));
        references.add(Values.of("id", id, "title", title));
        contextDocs.append("【").append(title).append("】");
        if (!body.isBlank()) contextDocs.append(body).append("\n");
        if (!attrs.str("habitat").isBlank()) contextDocs.append("生境：").append(attrs.str("habitat")).append("\n");
        if (!attrs.str("traits").isBlank()) contextDocs.append("特征：").append(attrs.str("traits")).append("\n");
      }
    }

    // 2. 读取同一会话最近 6 条消息作为多轮对话上下文
    var history = new ArrayList<Map<String, String>>();
    if (sessionId != null) {
      Item session = store.raw(sessionId, "session");
      if (!Objects.equals(session.ownerId, actor.id())) throw Problem.forbidden();
      var recent = store.db().queryForList(
          "select category, body from item where kind='message' and parent_id=? and not deleted order by id desc limit 6",
          sessionId);
      Collections.reverse(recent);
      for (var m : recent) {
        String role = "用户".equals(m.get("category")) ? "user" : "assistant";
        history.add(Map.of("role", role, "content", Objects.toString(m.get("body"), "")));
      }
    }

    // 3. 若用户附带了照片，编码为 JPEG Base64 供多模态模型识别
    String pixels = assetId != null ? vision.pixels(actor, assetId) : null;
    Values questionMeta = Values.of("mode", pixels != null ? "图文问答" : "自然问答");

    Values meta = Values.of(
        "question", question,
        "references", references,
        "referenceId", references.isEmpty() ? null : references.get(0).get("id"),
        "referenceTitle", references.isEmpty() ? "" : references.get(0).str("title"));

    var steps = new ArrayList<String>();
    if (!references.isEmpty()) steps.add("匹配本地图鉴词条");
    if (pixels != null) steps.add("读取上传照片");

    // 4. 调用大模型（或仅返回图鉴检索/模拟提示）
    String answer;
    if (generate && (pixels != null ? ai.visionReady() : ai.textReady())) {
      String systemPrompt = "你是森知野生动植物识别与知识服务平台的科普助手。请用准确、清晰的中文回答用户问题。"
          + "若下方提供了平台图鉴参考资料，请优先依据资料回答，不要编造不存在的文献。"
          + (contextDocs.isEmpty() ? "" : "\n\n【平台图鉴参考资料】\n" + contextDocs);
      var reply = ai.askText(systemPrompt, history, question, pixels);
      answer = reply.content();
      steps.add("调用大模型生成回答");
      meta.putAll(reply.provenance());
      meta.put("mode", (!references.isEmpty() ? "图鉴溯源生成 · " : "大模型生成 · ") + reply.model());
    } else if (!contextDocs.isEmpty()) {
      answer = contextDocs.toString().strip();
      meta.put("mode", generate ? "模拟结果 · 图鉴模板问答" : "图鉴词条检索");
    } else {
      answer = "现有图鉴和指南还没有对应条目。可以补充物种名或观察背景，再查图鉴或转请专家。";
      meta.put("mode", generate ? "模拟结果 · 默认提示" : "图鉴词条检索");
    }
    meta.put("agentSteps", steps);

    // 5. 开启短事务写入会话、提问消息、回答消息以及回答溯源表 answer_reference
    return transactions.execute(tx -> {
      Item session;
      String shortTitle = question.substring(0, Math.min(70, question.length()));
      if (sessionId == null) {
        session = store.create(store.row(actor, "session", shortTitle, "进行中"));
      } else {
        session = store.raw(sessionId, "session");
        session.title = shortTitle;
        store.mapper().update(session);
      }
      Item user = store.row(actor, "message", "提问", "已保存");
      user.parentId = session.id;
      user.category = "用户";
      user.body = question;
      user.assetId = assetId;
      user.details(questionMeta);
      store.create(user);

      Item assistant = store.row(actor, "message", "知道的回答", "已保存");
      assistant.parentId = session.id;
      assistant.category = "回答";
      assistant.body = answer;
      assistant.details(meta);
      store.create(assistant);

      DomainLinks.reference(store, assistant);
      return assistant;
    });
  }
}
