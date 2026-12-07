package cn.senzhi;

import java.util.*;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;

/**
 * Resolves names in reading order and ordinal references against an earlier published source list.
 */
@Service
class CatalogSubjects {
  private final Store store;
  private static final String PUBLIC_SPECIES =
      " from directory_entry d join item i on i.id=d.id where d.tax_rank='种' and i.public_view and"
          + " not i.deleted ";

  CatalogSubjects(Store store) {
    this.store = store;
  }

  private record Mention(long id, int start, int end) {}

  private List<Mention> named(String question) {
    String text = question.toLowerCase(Locale.ROOT);
    var spans = new ArrayList<Mention>();
    store
        .db()
        .query(
            "select d.id,d.label,d.latin"
                + PUBLIC_SPECIES
                + "and ((length(d.label)>1 and locate(d.label,?)>0) or d.label=? "
                + "or (length(d.latin)>0 and locate(lower(d.latin),?)>0))",
            (org.springframework.jdbc.core.RowCallbackHandler)
                row -> {
                  long id = row.getLong(1);
                  addSpans(spans, text, row.getString(2), id, false);
                  addSpans(spans, text, row.getString(3), id, true);
                },
            question,
            question.strip(),
            text);
    spans.sort(
        Comparator.comparingInt(Mention::start)
            .thenComparing(Comparator.comparingInt(Mention::end).reversed())
            .thenComparingLong(Mention::id));
    var matches = new ArrayList<Mention>();
    var seen = new HashSet<Long>();
    int end = -1;
    for (Mention span : spans) {
      if (span.start() < end) continue;
      if (seen.add(span.id())) matches.add(span);
      end = span.end();
    }
    return matches;
  }

  private static void addSpans(
      List<Mention> spans, String text, String label, long id, boolean latin) {
    if (label == null || label.isBlank()) return;
    String term = label.toLowerCase(Locale.ROOT);
    for (int at = text.indexOf(term); at >= 0; at = text.indexOf(term, at + term.length())) {
      int end = at + term.length();
      if (!latin
          || (at == 0 || !latinLetter(text.charAt(at - 1)))
              && (end == text.length() || !latinLetter(text.charAt(end))))
        spans.add(new Mention(id, at, end));
    }
  }

  private static boolean latinLetter(char c) {
    return c >= 'a' && c <= 'z';
  }

  Long exact(String term) {
    if (term == null || term.isBlank()) return null;
    return store
        .db()
        .queryForList(
            "select d.id"
                + PUBLIC_SPECIES
                + "and (d.label=? or lower(d.latin)=lower(?)) order by d.id limit 1",
            Long.class,
            term,
            term)
        .stream()
        .findFirst()
        .orElse(null);
  }

  record Selection(List<Long> ids, boolean pointer, boolean followed, String clarification) {}

  private enum Pointer {
    FIRST("前者|前一种|第一种|第一个物种|the former"),
    LAST("后者|后一种|最后一种|the latter"),
    SECOND("第二种|第二个物种"),
    THIRD("第三种|第三个物种"),
    GROUP("它们|它俩|两者|二者|这[两三]种|上述[两三各]种|both species"),
    ONE("它(?!们|俩)|该物种|这种(?:动物|植物|鸟|树|花|物种)|这株|这棵|这只|上述物种|之前的物种|that species");

    final Pattern expression;

    Pointer(String expression) {
      this.expression = Pattern.compile(expression, Pattern.CASE_INSENSITIVE);
    }
  }

  Selection resolve(
      Actor actor, Long session, Long last, String question, String visual, boolean useHistory) {
    List<Mention> names = named(question);
    var combined = new ArrayList<>(names);
    var cache = new EnumMap<Pointer, List<Long>>(Pointer.class);
    boolean sawPointer = false, followed = false;
    for (Pointer kind : Pointer.values()) {
      var matcher = kind.expression.matcher(question);
      if (!matcher.find()) continue;
      sawPointer = true;
      if (!useHistory || kind == Pointer.ONE && !names.isEmpty()) continue;
      do {
        if (names.size() >= 2 && names.get(1).start() < matcher.start()) continue;
        List<Long> prior = cache.computeIfAbsent(kind, k -> previous(actor, session, last, k));
        if (prior.isEmpty()) {
          if (names.size() >= 2) continue;
          if (kind != Pointer.ONE)
            return new Selection(List.of(), true, false, "当前会话中找不到这组物种，请写出你想了解的物种名称。");
          if (!previous(actor, session, last, Pointer.GROUP).isEmpty())
            return new Selection(List.of(), true, false, "前文涉及多个物种，你想了解其中哪一种？");
        } else {
          followed = true;
          for (long id : prior) combined.add(new Mention(id, matcher.start(), matcher.end()));
        }
      } while (matcher.find());
    }
    combined.sort(Comparator.comparingInt(Mention::start));
    List<Long> ids = combined.stream().map(Mention::id).distinct().toList();
    if (ids.isEmpty() && !visual.isBlank()) {
      Long candidate = exact(visual);
      if (candidate != null) ids = List.of(candidate);
    }
    return new Selection(ids, sawPointer, followed, "");
  }

  private List<Long> previous(Actor actor, Long session, Long last, Pointer pointer) {
    if (session == null || last == null) return List.of();
    int minimum =
        switch (pointer) {
          case THIRD -> 3;
          case FIRST, LAST, SECOND, GROUP -> 2;
          default -> 1;
        };
    // Keep the original positions even if an entry was withdrawn. The reader rechecks visibility.
    var rows =
        store
            .db()
            .queryForList(
                "select m.attrs from item m where m.parent_id=? and m.owner_id=? and m.id<=? and"
                    + " m.kind='message' and m.category='回答' and not m.deleted and (select count(*)"
                    + " from answer_reference r join item t on t.id=r.target_id where"
                    + " r.message_id=m.id and t.kind='species')>=? order by m.id desc limit 1",
                String.class,
                session,
                actor.id(),
                last,
                minimum);
    if (rows.isEmpty()) return List.of();
    Values meta = Values.parse(rows.get(0));
    var ordered = new LinkedHashSet<Long>();
    if (meta.get("references") instanceof List<?> list)
      for (Object v : list)
        if (v instanceof Map<?, ?> m && m.get("id") instanceof Number id)
          ordered.add(id.longValue());
    if (ordered.isEmpty() && meta.id("referenceId") != null) ordered.add(meta.id("referenceId"));
    var ids = List.copyOf(ordered);
    if (ids.size() < minimum) return List.of();
    return switch (pointer) {
      case FIRST -> List.of(ids.get(0));
      case LAST -> List.of(ids.get(ids.size() - 1));
      case SECOND -> List.of(ids.get(1));
      case THIRD -> List.of(ids.get(2));
      case GROUP -> ids;
      case ONE -> ids.size() == 1 ? ids : List.of();
    };
  }
}
