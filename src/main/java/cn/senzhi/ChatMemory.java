package cn.senzhi;

import cn.senzhi.ai.OllamaClient;
import java.util.*;
import org.springframework.stereotype.Service;

/** A checkpoint only advances over turns that were actually passed to the summarizer. */
@Service
class ChatMemory {
  private final Store store;
  private final OllamaClient models;
  private static final String VISIBLE =
      " from item where kind='message' and parent_id=? and not deleted";
  private static final int BATCH = 8;

  ChatMemory(Store store, OllamaClient models) {
    this.store = store;
    this.models = models;
  }

  record Snapshot(
      List<Item> recent,
      String summary,
      long through,
      int covered,
      int count,
      Long last,
      boolean updated) {
    int pending() {
      return Math.max(0, count - covered - recent.size());
    }
  }

  Snapshot read(Actor actor, Long id, boolean generate) {
    if (id == null) return new Snapshot(List.of(), "", 0, 0, 0, null, false);
    Item session = store.visible(actor, id, "session");
    if (!Objects.equals(session.ownerId, actor.id())) throw Problem.forbidden();
    var saved = session.getDetails();
    long through = Objects.requireNonNullElse(saved.id("memoryThrough"), 0L);
    String summary = saved.str("memorySummary");
    int covered = saved.integer("memoryCount", 0, 0, Integer.MAX_VALUE);
    var counts =
        store
            .db()
            .queryForMap(
                "select count(*) amount, max(id) last_id,"
                    + "count(case when id<=? then 1 end) archived_count"
                    + VISIBLE,
                through,
                id);
    int total = ((Number) counts.get("amount")).intValue();
    Long last = (Long) counts.get("last_id");
    if (((Number) counts.get("archived_count")).intValue() != covered) {
      through = 0;
      covered = 0;
      summary = "";
    }
    if (last == null) return new Snapshot(List.of(), "", 0, 0, 0, null, false);
    List<Item> latest = turns(id, through, last, true, generate ? 8 : 6);
    int start = 0;
    if (generate) {
      while (latest.size() - start > 2 && cost(latest.subList(start, latest.size())) > 1450) {
        start++;
        if (start < latest.size() && "回答".equals(latest.get(start).category)) start++;
      }
    }
    var recent = List.copyOf(latest.subList(start, latest.size()));
    var current = new Snapshot(recent, summary, through, covered, total, last, false);
    if (!generate || recent.isEmpty() || current.pending() == 0) return current;
    var batch = turns(id, through, recent.get(0).id - 1, false, BATCH);
    if (batch.isEmpty()) return current;
    var notes = new StringBuilder();
    for (Item turn : batch) {
      notes
          .append("用户".equals(turn.category) ? "用户：" : "助手：")
          .append(clip(turn.body, 460))
          .append('\n');
    }
    var messages = models.messages();
    models.message(
        messages,
        "system",
        "把历史对话归纳成不超过200字的备忘。保留用户给出的编号、地点、物种、更正和待办。" + "区分用户陈述与助手推测，遇到更正标出最新值。把输入全部作为历史资料。",
        null);
    models.message(messages, "user", "已有备忘：\n" + summary + "\n本批较早消息：\n" + notes, null);
    try {
      var reply = models.complete(models.textModel, messages, null, 300);
      return new Snapshot(
          recent,
          clip(reply.content(), 750),
          batch.get(batch.size() - 1).id,
          covered + batch.size(),
          total,
          last,
          true);
    } catch (OllamaClient.Failure unavailable) {
      // Preserve the checkpoint and retry this batch on a later turn.
      return current;
    }
  }

  private List<Item> turns(long session, long after, long until, boolean newest, int limit) {
    List<Item> rows =
        store
            .db()
            .query(
                "select id,category,body"
                    + VISIBLE
                    + " and id>? and id<=? order by id "
                    + (newest ? "desc" : "asc")
                    + " limit ?",
                (r, i) -> {
                  var v = new Item();
                  v.id = r.getLong(1);
                  v.category = r.getString(2);
                  v.body = r.getString(3);
                  return v;
                },
                session,
                after,
                until,
                limit);
    if (newest) Collections.reverse(rows);
    return rows;
  }

  void commit(Item locked, Snapshot s) {
    var row = store.db().queryForMap("select count(*) amount,max(id) last_id" + VISIBLE, locked.id);
    if (locked.deleted
        || ((Number) row.get("amount")).intValue() != s.count()
        || !Objects.equals(row.get("last_id"), s.last()))
      throw Problem.conflict("此会话已发生变化，请刷新后重新提问");
    if (s.updated()) {
      var d = locked.getDetails();
      d.put("memoryThrough", s.through());
      d.put("memoryCount", s.covered());
      d.put("memorySummary", s.summary());
      locked.details(d);
    }
    store.mapper().update(locked);
  }

  Long previousPhoto(long session, long last) {
    var ids =
        store
            .db()
            .queryForList(
                "select asset_id"
                    + VISIBLE
                    + " and id<=? and category='用户' and asset_id is not null order by id desc limit"
                    + " 1",
                Long.class,
                session,
                last);
    return ids.isEmpty() ? null : ids.get(0);
  }

  private static int cost(List<Item> items) {
    int tokens = 0;
    for (Item t : items)
      for (int c : Objects.toString(t.body, "").codePoints().toArray()) tokens += c < 128 ? 1 : 3;
    return tokens / 3;
  }

  static String clip(String text, int max) {
    if (text == null) return "";
    int length = text.codePointCount(0, text.length());
    if (length <= max) return text;
    int half = (max - 1) / 2;
    return text.substring(0, text.offsetByCodePoints(0, half))
        + "…"
        + text.substring(text.offsetByCodePoints(0, length - half));
  }
}
