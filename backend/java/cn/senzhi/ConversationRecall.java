package cn.senzhi;

import java.util.*;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.stereotype.Service;

/** Finds relevant passages in this user's original turns, including text omitted by a summary. */
@Service
class ConversationRecall {
  private final Store store;
  private static final Pattern RECALL =
      Pattern.compile(
          "之前|上次|上一轮|刚才|曾经|前面|最初|最早|第一轮|第一条记录|记录里|记录中|一开始|更正|改成|改为|记得|还记|我.{0,12}(记录|提到|说过|给|写|编号|代号|地点|颜色|偏好|选的)|(?i:\\b(remember|recall|earlier|previously|my"
              + " original|my latest|I told you)\\b)");
  private static final Pattern TERMS = Pattern.compile("\\p{IsHan}+|[a-z0-9]+(?:[-_/][a-z0-9]+)*");
  private static final Pattern SENTENCES = Pattern.compile("[^。！？；;!?\\n]+[。！？；;!?]?");
  private static final Set<String> COMMON =
      Set.of(
          "是什么", "什么", "的是", "了吗", "那个", "之前", "只写", "告诉", "请问", "告诉我", "我在", "知道", "一个", "前面",
          "the", "what", "that", "was", "you", "and");

  ConversationRecall(Store store) {
    this.store = store;
  }

  record Passage(long id, String text) {}

  private record Hit(long id, int score, String text) {}

  List<Passage> find(Actor actor, Long session, Long last, String question) {
    if (session == null || last == null || !RECALL.matcher(question).find()) return List.of();
    var terms = terms(question);
    if (terms.isEmpty()) return List.of();
    boolean earliest = question.matches("(?is).*(最初|最早|第一轮|一开始|最先|original|first).*");
    Comparator<Hit> rank =
        Comparator.comparingInt(Hit::score)
            .thenComparingLong(hit -> earliest ? -hit.id() : hit.id());
    var best = new PriorityQueue<>(rank);
    // One parent-index scan, bounded in-memory state. Assistant guesses are never recalled as user
    // notes.
    store
        .db()
        .query(
            "select id,body from item where parent_id=? and owner_id=? and kind='message'"
                + " and category='用户' and not deleted and id<=? order by id",
            (RowCallbackHandler)
                row -> {
                  String body = row.getString(2);
                  if (body == null) return;
                  Hit hit = passage(row.getLong(1), body, terms);
                  if (hit != null) {
                    best.add(hit);
                    if (best.size() > 3) best.remove();
                  }
                },
            session,
            actor.id(),
            last);
    return best.stream()
        .sorted(Comparator.comparingLong(Hit::id))
        .map(hit -> new Passage(hit.id(), hit.text()))
        .toList();
  }

  private static Map<String, Integer> terms(String question) {
    var terms = new LinkedHashMap<String, Integer>();
    var matcher = TERMS.matcher(question.toLowerCase(Locale.ROOT));
    while (matcher.find() && terms.size() < 60) {
      String word = matcher.group();
      if (word.codePointAt(0) < 128) {
        if (word.length() > 1 && !COMMON.contains(word)) terms.put(word, 5);
        continue;
      }
      int[] chars = word.codePoints().toArray();
      for (int i = 0; i < chars.length - 1 && terms.size() < 60; i++) {
        for (int len = 2; len <= 3 && i + len <= chars.length; len++) {
          String gram = new String(chars, i, len);
          if (!COMMON.contains(gram)) terms.put(gram, len == 3 ? 4 : 2);
        }
      }
    }
    return terms;
  }

  private static Hit passage(long id, String body, Map<String, Integer> terms) {
    var sentences = SENTENCES.matcher(body);
    Hit best = null;
    while (sentences.find()) {
      int begin = sentences.start(), end = sentences.end();
      for (int pos = begin; pos < end; pos += 112) {
        int stop = Math.min(end, pos + 180);
        String window = body.substring(pos, stop).toLowerCase(Locale.ROOT);
        int score = 0;
        for (var term : terms.entrySet())
          if (window.contains(term.getKey())) score += term.getValue();
        if (window.contains("？") || window.contains("?") || window.contains("只写")) score -= 5;
        if (score >= 4 && (best == null || score > best.score())) {
          int from = Math.max(0, pos - 18), to = Math.min(body.length(), stop + 28);
          if (from > 0 && Character.isLowSurrogate(body.charAt(from))) from--;
          if (to < body.length() && Character.isLowSurrogate(body.charAt(to))) to++;
          best = new Hit(id, score, body.substring(from, to).strip());
        }
        if (stop == end) break;
      }
    }
    return best;
  }
}
