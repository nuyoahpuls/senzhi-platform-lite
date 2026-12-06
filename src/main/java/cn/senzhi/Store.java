package cn.senzhi;

import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class Store {
  static final Set<String> KINDS =
      Set.of(
          "unit",
          "project",
          "area",
          "zone",
          "task",
          "plan",
          "point",
          "flight",
          "exception",
          "species",
          "taxon",
          "relation",
          "article",
          "favorite",
          "bookmark",
          "sample",
          "identify",
          "individual",
          "track",
          "observation",
          "review",
          "session",
          "message",
          "post",
          "comment",
          "like",
          "report",
          "question",
          "reply",
          "expertApplication",
          "suggestion",
          "notice",
          "setting");
  private final ItemMapper mapper;
  private final JdbcTemplate db;
  private final Audit audit;

  Store(ItemMapper mapper, JdbcTemplate db, Audit audit) {
    this.mapper = mapper;
    this.db = db;
    this.audit = audit;
  }

  JdbcTemplate db() {
    return db;
  }

  ItemMapper mapper() {
    return mapper;
  }

  Audit audit() {
    return audit;
  }

  Item raw(long id, String... kinds) {
    Item r = mapper.one(id);
    if (r == null) throw Problem.missing();
    if (kinds.length > 0 && !Arrays.asList(kinds).contains(r.kind)) throw Problem.bad("关联记录类型不符");
    return r;
  }

  Item locked(long id) {
    Item r = mapper.lock(id);
    if (r == null) throw Problem.missing();
    return r;
  }

  Item visible(Actor a, long id, String... kinds) {
    var rows = mapper.list(a, Values.of("id", id), 1, 0);
    if (rows.isEmpty()) throw Problem.forbidden();
    Item i = rows.get(0);
    if (kinds.length > 0 && !Arrays.asList(kinds).contains(i.kind)) throw Problem.bad("关联记录类型不符");
    return i;
  }

  void own(Actor a, Item i) {
    a.requireLogin();
    if (!a.is("SUPER") && i.ownerId != a.id()) throw Problem.forbidden();
  }

  void expert(Actor a, Item r) {
    a.require("EXPERT", "SUPER");
    audit.actingAs(a, "EXPERT");
    if (!a.is("SUPER") && !Objects.equals(a.id(), r.assigneeId)) throw Problem.forbidden();
  }

  void manager(Actor a, Long unit) {
    a.require("MANAGER", "SUPER");
    audit.actingAs(a, "MANAGER");
    if (!a.is("SUPER") && !Objects.equals(a.unitId(), unit)) throw Problem.forbidden();
  }

  void executor(Actor a, Item task) {
    a.require("WORKER", "SUPER");
    audit.actingAs(a, "WORKER");
    if (!a.is("SUPER")
        && (!Objects.equals(a.id(), task.assigneeId) || !Objects.equals(a.unitId(), task.unitId)))
      throw Problem.forbidden();
  }

  Item create(Item i) {
    mapper.insert(i);
    return i;
  }

  Item row(Actor a, String kind, String title, String state) {
    a.requireLogin();
    return new Item(kind, title, state, a.id());
  }

  void state(Actor a, Item i, String next, String note) {
    String old = i.state;
    i.state = next;
    mapper.update(i);
    i.version++;
    audit.event(a, "状态流转", i.kind, i.id, old, next, note);
  }

  void expect(Item i, String... states) {
    if (!Arrays.asList(states).contains(i.state))
      throw Problem.conflict("当前状态为“" + i.state + "”，请刷新后操作");
  }

  void notify(Long recipient, Item target, String text) {
    if (recipient == null) return;
    Item n = new Item("notice", text, "未读", recipient);
    n.parentId = target.id;
    create(n);
    Delivery.enqueue(db, n.id, recipient);
  }

  void reply(Actor a, Item target, String action, String text, Long asset) {
    Item i = row(a, "reply", action, "已记录");
    i.parentId = target.id;
    i.body = text;
    i.assetId = asset;
    create(i);
  }

  Values filters(Values in) {
    Values f = new Values();
    for (String key : List.of("kind", "q", "state", "category", "groupName", "sort"))
      if (!in.str(key).isBlank()) f.put(key, in.text(key, 160));
    for (String key : List.of("speciesId", "unitId", "areaId", "parentId", "taskId", "ownerId"))
      if (in.id(key) != null) f.put(key, in.id(key));
    for (String key : List.of("mine", "assigned", "publicOnly", "unknown"))
      if (in.flag(key)) f.put(key, true);
    for (String key : List.of("since", "until"))
      if (!in.str(key).isBlank()) f.put(key, LocalDate.parse(in.str(key)).toString());
    if (in.id("taxonId") != null) {
      List<Long> ids =
          db.queryForList(
              "with recursive branch(id) as (select id from item where id=? and kind='taxon' and"
                  + " not deleted union all select i.id from item i join branch b on"
                  + " i.parent_id=b.id where i.kind='taxon' and not i.deleted) select id from"
                  + " branch",
              Long.class,
              in.id("taxonId"));
      f.put("taxonIds", ids.isEmpty() ? List.of(-1L) : ids);
    }
    return f;
  }

  Item project(Actor a, Item i) {
    if (i.kind.equals("observation")
        && !a.is("SUPER")
        && a.id() != i.ownerId
        && !(a.is("MANAGER") && Objects.equals(a.unitId(), i.unitId))
        && !(a.is("WORKER")
            && i.taskId != null
            && Objects.equals(raw(i.taskId).assigneeId, a.id()))) {
      i.details(
          i.getDetails()
              .only(
                  "date",
                  "habitat",
                  "phenophase",
                  "quantity",
                  "locationLabel",
                  "tentative",
                  "conclusion",
                  "source"));
      i.areaId = null;
      i.taskId = null;
      i.parentId = null;
    }
    return i;
  }

  long unreadNotices(Actor a) {
    return db.queryForObject(
        "select count(*) from item where kind='notice' and owner_id=? and state='未读' and not deleted",
        Long.class, a.id());
  }

  Values list(Actor a, String kind, Values in) {
    if (!KINDS.contains(kind)) throw new Problem(org.springframework.http.HttpStatus.NOT_FOUND, "列表不存在");
    Values f = filters(in);
    f.put("kind", kind);
    if (kind.equals("notice")) {
      a.requireLogin();
      f.put("mine", true);
    }
    int size = in.integer("size", 10, 1, 100);
    long total = mapper.count(a, f);
    int page =
        Math.min(in.integer("page", 1, 1, 1000000), Math.max(1, (int) ((total + size - 1) / size)));
    List<Item> rows = mapper.list(a, f, size, (page - 1) * size);
    Values result = Values.of("rows", rows, "page", page, "size", size, "total", total);
    if (a.signedIn() && "work".equals(in.str("space"))) {
      result.put("removableIds", rows.stream()
          .filter(row -> canRemoveFromList(a, row))
          .map(row -> row.id).toList());
    }
    rows.forEach(i -> project(a, i));
    return result;
  }

  List<Item> all(Actor a, String kind) {
    return mapper.list(a, Values.of("kind", kind), 20000, 0);
  }

  long count(String kind) {
    return db.queryForObject(
        "select count(*) from item where kind=? and not deleted", Long.class, kind);
  }

  void validateFile(Actor a, Long id) {
    if (id != null
        && db.queryForObject(
                "select count(*) from asset a where a.id=? and (owner_id=? or storage like 'guide/%'"
                    + " or (storage like 'bird-audio/%' and exists (select 1 from item p where"
                    + " p.kind='sample' and p.asset_id=a.id and p.public_view and not p.deleted)))",
                Integer.class, id, a.id())
            == 0) throw Problem.forbidden();
  }

  void attach(Actor a, Item i, List<Long> files) {
    for (Long id : files) {
      validateFile(a, id);
      db.update(
          "merge into attachment(item_id,asset_id) key(item_id,asset_id) values(?,?)", i.id, id);
    }
  }

  List<Long> attachments(long id) {
    return db.queryForList(
        "select asset_id from attachment where item_id=? order by asset_id", Long.class, id);
  }

  Item sample(Actor a, Long asset, Long species, Item obs, String label) {
    validateFile(a, asset);
    String mime =
        db.queryForObject("select mime from asset where id=? for update", String.class, asset);
    if (!(mime.startsWith("image/") || mime.startsWith("audio/"))) throw Problem.bad("样本须为图像或音频");
    List<Long> found =
        db.queryForList("select id from item where unique_key=?", Long.class, "asset:" + asset);
    if (!found.isEmpty()) {
      Item current = raw(found.get(0), "sample");
      sampleContext(current, obs);
      return current;
    }
    Item s = row(a, "sample", label, "已收录");
    s.assetId = asset;
    s.speciesId = species;
    s.uniqueKey = "asset:" + asset;
    s.category = mime.startsWith("audio") ? "音频" : "图像";
    if (obs != null) {
      s.parentId = obs.id;
      s.areaId = obs.areaId;
      s.unitId = obs.unitId;
      s.taskId = obs.taskId;
    }
    create(s);
    sampleContext(s, obs);
    return s;
  }

  void sampleContext(Item sample, Item source) {
    if (source != null)
      db.update(
          "merge into sample_context(sample_id,source_id,unit_id,area_id,task_id)"
              + " key(sample_id,source_id) values(?,?,?,?,?)",
          sample.id,
          source.id,
          source.unitId,
          source.areaId,
          source.taskId);
  }

  boolean removable(Actor a, Item r) {
    if (!a.signedIn()) return false;
    return switch (r.kind) {
      case "unit", "taxon", "species", "article", "relation", "setting" -> a.admin();
      case "project", "area", "zone", "task", "point" ->
          a.is("SUPER") || a.is("MANAGER") && Objects.equals(a.unitId(), r.unitId);
      case "post", "comment", "report", "suggestion", "expertApplication" ->
          a.admin() || r.ownerId == a.id();
      case "plan", "message", "reply", "like", "flight", "track", "exception" -> false;
      case "sample" ->
          a.admin()
              || r.ownerId == a.id()
              || a.is("MANAGER") && Objects.equals(a.unitId(), r.unitId);
      default -> a.is("SUPER") || r.ownerId == a.id();
    };
  }

  // Static workflow constraints can be checked for a whole page without database lookups.
  // References and concurrent changes are checked under the record lock on every write.
  boolean canRemoveFromList(Actor a, Item row) {
    return removable(a, row) && removalConflict(row) == null;
  }

  private String removalConflict(Item row) {
    return switch (row.kind) {
      case "point" -> "已发布的计划点属于版本快照，请重开计划生成新版本";
      case "task" -> Set.of("草稿", "已取消").contains(row.state) ? null : "请先取消未执行的任务";
      case "observation" -> "草稿".equals(row.state) ? null : "已提交的观察须保留审核依据";
      case "question" -> Set.of("待分配", "已关闭").contains(row.state) ? null : "专家正在处理该问题";
      default -> null;
    };
  }

  @Transactional
  public void remove(Actor a, String kind, long id) {
    a.requireLogin();
    Item r = locked(id);
    Problem.check(r.kind.equals(kind), "对象类型不一致");
    if (!removable(a, r)) throw Problem.forbidden();
    String conflict = removalConflict(r);
    if (conflict != null) throw Problem.conflict(conflict);
    if (Set.of("unit", "taxon", "species", "project", "area", "zone", "task", "point")
        .contains(kind)) {
      long refs =
          db.queryForObject(
              "select count(*) from item where not deleted and (parent_id=? or area_id=? or"
                  + " species_id=? or task_id=? or unit_id=?)",
              Long.class,
              id,
              id,
              id,
              id,
              id);
      if (kind.equals("unit"))
        refs += db.queryForObject("select count(*) from app_user where unit_id=?", Long.class, id);
      if (refs > 0) throw Problem.conflict("仍有关联资料、成员或历史成果，不能删除");
    }
    if (Set.of("species", "article").contains(kind)
        && db.queryForObject(
                "select count(*) from answer_reference where target_id=?", Long.class, id)
            > 0) throw Problem.conflict("条目已被问答引用，须保留来源");
    if (kind.equals("species")
        && db.queryForObject(
                "select count(*) from identify_candidate where species_id=?", Long.class, id)
            > 0) throw Problem.conflict("物种已关联识别候选历史");
    if (kind.equals("species")) {
      String path =
          db.queryForObject("select lineage from directory_entry where id=?", String.class, id);
      for (String x : path.split("/"))
        if (!x.isBlank())
          db.update(
              "update directory_entry set child_count=child_count-1 where id=? and tax_rank<>'种'",
              Long.valueOf(x));
    }
    if (Set.of("favorite", "bookmark", "like").contains(kind))
      db.update("delete from user_reaction where record_id=?", id);
    r.deleted = true;
    r.publicView = false;
    r.uniqueKey = null;
    mapper.update(r);
    audit.event(a, "移出列表", kind, id, r.state, "已归档", "");
  }
}
