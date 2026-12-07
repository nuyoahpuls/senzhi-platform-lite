package cn.senzhi;

import jakarta.servlet.http.*;
import java.io.*;
import java.util.*;
import org.springframework.core.io.Resource;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api")
public class Api {
  final Accounts accounts;
  final Store st;
  final Directory dir;
  final Knowledge know;
  final MediaService media;
  final Workflows work;
  final Reports reports;

  Api(
      Accounts accounts,
      Store st,
      Directory dir,
      Knowledge know,
      MediaService media,
      Workflows work,
      Reports reports) {
    this.accounts = accounts;
    this.st = st;
    this.dir = dir;
    this.know = know;
    this.media = media;
    this.work = work;
    this.reports = reports;
  }

  @GetMapping("/android.apk")
  ResponseEntity<Resource> apk() {
    var packaged = java.nio.file.Path.of("android/senzhi-field.apk").toFile();
    var built = java.nio.file.Path.of("android/app/build/outputs/apk/debug/app-debug.apk").toFile();
    Resource f = new org.springframework.core.io.FileSystemResource(
        built.isFile() && built.lastModified() >= packaged.lastModified() ? built : packaged);
    if (!f.exists()) throw Problem.missing();
    return ResponseEntity.ok()
        .header("Content-Disposition", "attachment; filename=senzhi-field.apk")
        .contentType(MediaType.parseMediaType("application/vnd.android.package-archive"))
        .body(f);
  }

  @GetMapping("/desktop-location.java")
  ResponseEntity<Resource> desktopLocation() {
    Resource source =
        new org.springframework.core.io.FileSystemResource(
            "android/app/src/main/java/cn/senzhi/mobile/PortalGateway.java");
    if (!source.exists()) throw Problem.missing();
    return ResponseEntity.ok()
        .header("Content-Disposition", "attachment; filename=PortalGateway.java")
        .contentType(MediaType.APPLICATION_OCTET_STREAM)
        .body(source);
  }

  @GetMapping("/bird-audio/coverage.csv")
  ResponseEntity<byte[]> birdCoverage() {
    return ResponseEntity.ok().contentType(MediaType.parseMediaType("text/csv;charset=UTF-8"))
        .header("Content-Disposition", "attachment; filename=senzhi-bird-coverage.csv")
        .body(BirdRecordings.coverageCsv(st).getBytes(java.nio.charset.StandardCharsets.UTF_8));
  }

  @GetMapping("/demo/identify")
  Object guestExample(@RequestParam String type, @RequestParam(defaultValue = "") String category) {
    return know.guestExample(type, category);
  }

  @GetMapping("/home")
  Object home() {
    return reports.home();
  }

  @GetMapping("/relations/{id}/neighbors")
  Object neighbors(@PathVariable long id, HttpServletRequest r) {
    return DomainLinks.neighbors(st, accounts.current(r), id);
  }

  @GetMapping("/chat/history")
  Object chatHistory(
      @RequestParam(defaultValue = "") String q,
      @RequestParam(defaultValue = "1") int page,
      HttpServletRequest r) {
    return know.history(accounts.current(r), q, page);
  }

  @PostMapping("/identify/{id}/review")
  Object reviewResult(@PathVariable long id, @RequestBody Values data, HttpServletRequest r) {
    return work.reviewResult(accounts.current(r), id, data);
  }

  @GetMapping("/map/basemap")
  ResponseEntity<?> basemap(@org.springframework.beans.factory.annotation.Value("${SENZHI_BASEMAP_FILE:}") String file) {
    if (file.isBlank()) {
      file = "database/basemaps/course.json";
      if (!java.nio.file.Files.isReadable(java.nio.file.Path.of(file)))
        return ResponseEntity.ok(Map.of("features", List.of(), "attribution", ""));
    }
    Resource map = new org.springframework.core.io.FileSystemResource(file);
    if (!map.isReadable()) throw Problem.missing();
    return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(map);
  }

  @GetMapping("/map/regions")
  Object publicRegions() {
    Map<String, Integer> groups = new TreeMap<>();
    for (Item row : st.all(Actor.guest(), "observation")) {
      if (!row.publicView || !"已通过".equals(row.state) || row.taskId != null) continue;
      String place = row.getDetails().str("locationLabel");
      String label = place.contains("北京") ? "北京市" : "其他公开地区";
      groups.merge(label, 1, Integer::sum);
    }
    return groups.entrySet().stream()
        .map(
            e ->
                Values.of(
                    "label",
                    e.getKey(),
                    "count",
                    e.getValue(),
                    "xy",
                    "北京市".equals(e.getKey()) ? List.of(116.40, 39.91) : null))
        .toList();
  }

  @GetMapping("/me")
  Object me(HttpServletRequest r) {
    return accounts.current(r);
  }

  @PostMapping("/auth/register")
  Object register(@RequestBody Values v) {
    return accounts.register(v);
  }

  @PostMapping("/auth/login")
  Object login(@RequestBody Values v, HttpServletRequest r) {
    return accounts.login(v, r);
  }

  @PostMapping("/auth/reset")
  Object reset(@RequestBody Values v) {
    accounts.reset(v);
    return Map.of("ok", true);
  }

  @PostMapping("/auth/logout")
  Object logout(HttpServletRequest r) {
    HttpSession s = r.getSession(false);
    if (s != null) s.invalidate();
    return Map.of("ok", true);
  }

  @PostMapping("/profile")
  Object profile(@RequestBody Values v, HttpServletRequest r) {
    return accounts.profile(accounts.current(r), v);
  }

  @GetMapping("/directory")
  Object tree(@RequestParam Map<String, String> q) {
    return dir.tree(new Values(q));
  }

  @GetMapping("/directory/{id}/path")
  Object path(@PathVariable long id) {
    return dir.path(id);
  }

  @GetMapping("/species/{id}/references")
  Object references(@PathVariable long id, @RequestParam Map<String, String> q) {
    st.raw(id, "species");
    return dir.references(id, new Values(q));
  }

  @GetMapping("/areas/{id}/map")
  Object areaMap(@PathVariable long id, HttpServletRequest request) {
    return reports.areaMap(accounts.current(request), id);
  }

  @GetMapping("/overview")
  Object overview(HttpServletRequest r, @RequestParam Map<String, String> q) {
    return reports.overview(accounts.current(r), new Values(q));
  }

  @GetMapping("/overview/samples")
  Object overviewSamples(HttpServletRequest r, @RequestParam Map<String, String> q) {
    return reports.overviewSamples(accounts.current(r), new Values(q));
  }

  @GetMapping("/notices/unread")
  Object unreadNotices(HttpServletRequest r) {
    Actor viewer = accounts.current(r);
    viewer.requireLogin();
    return Map.of("count", st.unreadNotices(viewer));
  }

  @GetMapping("/field-results")
  Object results(HttpServletRequest r, @RequestParam Map<String, String> q) {
    return reports.fieldSummary(accounts.current(r), new Values(q));
  }

  @GetMapping("/export.csv")
  ResponseEntity<String> export(HttpServletRequest r, @RequestParam Map<String, String> q) {
    return ResponseEntity.ok()
        .header("Content-Disposition", "attachment; filename=senzhi-survey.csv")
        .contentType(MediaType.parseMediaType("text/csv;charset=UTF-8"))
        .body(reports.export(accounts.current(r), new Values(q)));
  }

  @GetMapping("/list/{kind}")
  Object list(
      @PathVariable String kind, @RequestParam Map<String, String> q, HttpServletRequest r) {
    Actor a = accounts.current(r);
    Values v = new Values(q);
    if (kind.equals("user")) return systemList(a, "account", v);
    if (Set.of("unit", "post", "comment").contains(kind)) a.require("ADMIN", "SUPER");
    if (Set.of("area", "task").contains(kind)) a.require("SUPER", "ADMIN", "MANAGER", "WORKER");
    if (kind.equals("species")) return dir.search(v);
    if (kind.equals("account") || kind.equals("log")) return systemList(a, kind, v);
    if (kind.equals("favorite") && v.flag("mapped")) {
      a.requireLogin();
      return st.mapper().favoritesWithSpecies(a.id());
    }
    Values page = st.list(a, kind, v);
    if (kind.equals("area")) {
      for (Object entry : (List<?>) page.get("rows")) {
        Item area = (Item) entry;
        Values attrs = area.getDetails();
        attrs.put("taskCount", st.mapper().count(a, Values.of("kind","task","areaId",area.id)));
        area.details(attrs);
      }
    }
    return page;
  }

  Values systemList(Actor a, String kind, Values v) {
    boolean log = kind.equals("log");
    if (log) a.require("SUPER", "ADMIN");
    else a.require("SUPER", "ADMIN", "MANAGER");
    List<Object> p = new ArrayList<>();
    String where =
        log
            ? " from audit_log l left join app_user u on l.actor_id=u.id left join item target on"
                + " target.id=l.object_id and (target.kind=l.object_type or l.object_type='接口')"
                + " where l.archived=?"
            : " from app_user u where 1=1";
    if (log) {
      p.add(v.flag("archived"));
      if (v.flag("businessOnly"))
        where +=
            " and l.action_name<>'登录' and (l.object_type<>'接口' or l.object_id is not null or"
                + " l.next_state='拒绝')";
    }
    if (!log && a.is("MANAGER")) {
      where += " and (u.unit_id=? or (u.unit_id is null and u.role='USER'))";
      p.add(a.unitId());
    }
    if (!log && v.id("id") != null) {
      where += " and u.id=?";
      p.add(v.requireId("id"));
    }
    if (log && v.id("actorId") != null) {
      where += " and l.actor_id=?";
      p.add(v.requireId("actorId"));
    }
    if (log && v.id("targetAccountId") != null) {
      where += " and l.object_type='账号' and l.action_name='调整账号授权' and l.object_id=?";
      p.add(v.requireId("targetAccountId"));
    }
    if (!v.str("q").isEmpty()) {
      where +=
          log
              ? " and (l.action_name like ? or u.name like ? or l.object_type like ? or u.login"
                  + " like ? or l.note like ? or target.title like ? or cast(l.object_id as"
                  + " varchar) like ?)"
              : " and (u.login like ? or u.name like ? or u.role like ?)";
      String q = "%" + v.text("q", 100) + "%";
      p.addAll(List.of(q, q, q));
      if (log) p.addAll(List.of(q, q, q, q));
    }
    if (log) {
      Values f = st.filters(v);
      if (f.containsKey("since")) {
        where += " and l.created_at>=cast(? as date)";
        p.add(f.get("since"));
      }
      if (f.containsKey("until")) {
        where += " and l.created_at<dateadd(day,1,cast(? as date))";
        p.add(f.get("until"));
      }
    }
    if (!log && !v.str("role").isBlank()) {
      where += " and u.role=?";
      p.add(v.str("role"));
    }
    long total = st.db().queryForObject("select count(*)" + where, Long.class, p.toArray());
    int size = v.integer("size", 10, 1, 100),
        page =
            Math.min(
                v.integer("page", 1, 1, 1000000), Math.max(1, (int) ((total + size - 1) / size)));
    p.add(size);
    p.add((page - 1) * size);
    String cols =
        log
            ? "l.*,u.name actor,u.login actor_login,target.title object_title,target.kind"
                + " business_kind"
            : "u.id,u.name,u.name title,u.login,u.role,u.active,u.unit_id,(select"
                + " max(application_id) from expert_profile e where e.user_id=u.id)"
                + " certification_id,(select certification_status from expert_profile e where"
                + " e.user_id=u.id order by e.application_id desc nulls last limit 1)"
                + " certification_status";
    var rows = st.db().queryForList(
                "select "
                    + cols
                    + where
                    + " order by "
                    + (log ? "l.id" : "u.id")
                    + " desc limit ? offset ?",
                p.toArray());
    Values result = Values.of("rows", rows, "total", total, "page", page, "size", size);
    if (log) return result;

    long superCount = st.db().queryForObject(
        "select count(*) from app_user where active and role='SUPER'", Long.class);
    for (var user : rows) {
      String userRole = (String) user.get("role");
      boolean active = Boolean.TRUE.equals(user.get("active"));
      boolean editable = accounts.canManageTarget(a, userRole, (Long) user.get("unit_id"), active);
      boolean protectedSuper = active && userRole.equals("SUPER") && superCount == 1;
      user.put("canAuthorize", editable);
      user.put("canDeactivate", editable && active && a.admin() && !protectedSuper);
      user.put("protectedSuper", protectedSuper);
    }
    return result;
  }

  @GetMapping("/choices")
  Object choices(HttpServletRequest r) {
    Actor a = accounts.current(r);
    a.requireLogin();
    List<?> experts =
        st.db()
            .queryForList(
                "select id,name from app_user where active and role='EXPERT' order by id");
    List<?> workers =
        a.is("SUPER")
            ? st.db()
                .queryForList("select id,name,unit_id from app_user where active and role='WORKER'")
            : st.db()
                .queryForList(
                    "select id,name,unit_id from app_user where active and role='WORKER' and"
                        + " unit_id=?",
                    a.unitId());
    return Values.of(
        "experts",
        experts,
        "projectLeaders",
        a.is("SUPER")
            ? st.db()
                .queryForList(
                    "select id,name,unit_id from app_user where active and role in"
                        + " ('MANAGER','WORKER') order by unit_id,role,id")
            : a.is("MANAGER")
                ? st.db()
                    .queryForList(
                        "select id,name,unit_id from app_user where active and role in"
                            + " ('MANAGER','WORKER') and unit_id=? order by role,id",
                        a.unitId())
                : List.of(),
        "workers",
        workers,
        "units",
        st.all(a, "unit"),
        "areas",
        st.all(a, "area"),
        "zones",
        st.all(a, "zone"),
        "projects",
        st.all(a, "project"),
        "featured",
        st.db()
            .queryForList(
                "select i.id,i.title,i.category from item i join asset f on f.id=i.asset_id join local_media lm on lm.asset_id=f.id where"
                    + " i.kind='species' and i.public_view and not i.deleted order by"
                    + " title"),
        "examples",
        st.db()
            .queryForList(
                "select i.id,i.asset_id,i.title,i.category,s.id species_id,s.title"
                    + " species_name,s.category"
                    + " species_group,f.filename,f.mime,f.bytes,f.credit,f.source_url from item i"
                    + " left join item s on s.id=i.species_id and s.public_view and not s.deleted join asset f on"
                    + " i.asset_id=f.id join local_media lm on lm.asset_id=f.id where i.kind='sample' and i.public_view and not i.deleted"
                    + " order by i.category,i.id"));
  }

  @GetMapping("/item/{id}")
  Object detail(@PathVariable long id, HttpServletRequest r) {
    Actor a = accounts.current(r);
    Item i = st.project(a, st.visible(a, id));
    Values result =
        Values.of("row", i, "canDelete", st.removable(a, i), "files", st.attachments(id));
    if (i.kind.equals("review") && i.parentId != null) {
      Item source = work.countSource(st.raw(i.parentId, "observation"));
      if (source != null) {
        Values counts = source.getDetails();
        result.put("countReview", Values.of("count", counts.get("count"), "correctedCount", counts.get("correctedCount")));
      }
    }
    if (i.kind.equals("species")) {
      var introduction =
          st.db()
              .queryForList(
                  "select summary,url,attribution,license from species_reference where species_id=?"
                      + " and resource_type='物种介绍' and not archived order by id limit 1",
                  id);
      if (!introduction.isEmpty()) result.put("introduction", introduction.get(0));
      result.put("profiles", dir.profiles(id));
      result.put("birdRecordings", BirdRecordings.forSpecies(st, id));
      result.put(
          "vouchers",
          st.db()
              .queryForList(
                  "select name,url,attribution,license,summary from species_reference where"
                      + " species_id=? and not archived and resource_type in ('馆藏与分布记录','分类资料')"
                      + " order by id limit 3",
                  id));
      if (i.assetId != null && !media.available(i.assetId)) i.assetId = null;
      if (i.assetId != null) {
        var cover = media.metadata(a, i.assetId);
        result.put(
            "cover",
            Values.of(
                "id", i.assetId, "credit", cover.get("credit"), "url", cover.get("source_url")));
      }
      result.put("evidence", KnowledgeEvidence.read(st, id));
      result.put("path", dir.path(id));
      result.put(
          "taxonomy",
          st.db()
              .queryForMap(
                  "select latin,label,authority,external_key,cast(synonyms as varchar) aliases from"
                      + " directory_entry where id=?",
                  id));
      result.put("links", st.mapper().relatedSpecies(id));
      result.put(
          "imageCount",
          st.mapper().count(a, Values.of("kind", "sample", "speciesId", id, "category", "图像")));
      result.put(
          "audioCount",
          st.mapper().count(a, Values.of("kind", "sample", "speciesId", id, "category", "音频")));
      result.put(
          "favorite",
          a.signedIn()
              ? st.db()
                  .queryForList(
                      "select id from item where unique_key=? and not deleted",
                      Long.class,
                      "favorite:" + a.id() + ":" + id)
              : List.of());
    }
    if (i.kind.equals("sample") && i.assetId != null) {
      var m = media.metadata(a, i.assetId);
      result.put("canReadOriginal", media.canReadOriginal(a, i.assetId, m));
      result.put(
          "fileInfo",
          Values.of(
              "filename",
              m.get("filename"),
              "mime",
              m.get("mime"),
              "credit",
              m.get("credit"),
              "source",
              m.get("source_url"),
              "bytes",
              m.get("bytes")));
    }
    if (i.kind.equals("observation") && i.taskId != null &&
        (a.is("SUPER") || a.id() == i.ownerId || a.is("MANAGER") && Objects.equals(a.unitId(), i.unitId))) {
      result.put("revisions", st.db().query(
          "select r.version,r.reason,r.created_at,r.snapshot,u.name from observation_revision r "
              + "join app_user u on u.id=r.reviewer_id where r.observation_id=? order by r.version desc",
          (rs, n) -> Values.of("version", rs.getInt(1), "reason", rs.getString(2),
              "time", rs.getTimestamp(3).toInstant(), "snapshot", Values.parse(rs.getString(4)),
              "reviewer", rs.getString(5)), i.id));
      Item task = st.raw(i.taskId, "task");
      result.put("canReturnObservation", (a.is("SUPER") || a.is("MANAGER") && Objects.equals(a.unitId(), i.unitId))
          && "已提交".equals(i.state) && Set.of("待验收","进行中","需补正").contains(task.state)
          && Objects.equals(task.getDetails().id("planId"), i.getDetails().id("planId")));
    }
    if (i.kind.equals("project")) {
      var team = st.mapper().projectRoster(id);
      result.put("members", team.members);
      result.put("memberIds", team.members.stream().map(member -> member.id).toList());
      var details = i.getDetails();
      details.put(
          "members", String.join("、", team.members.stream().map(member -> member.name).toList()));
      i.details(details);
    }
    if (i.kind.equals("task")) {
      if (a.is("SUPER")
          || (a.is("MANAGER") && Objects.equals(i.unitId, a.unitId()))
          || (a.is("WORKER")
              && Objects.equals(i.assigneeId, a.id())
              && Objects.equals(i.unitId, a.unitId())))
        result.put("positions", reports.mapObservations(Values.of("taskId", id)));
      Long plan = i.getDetails().id("planId");
      if (plan != null)
        result.put(
            "points", st.mapper().list(a, Values.of("kind", "point", "parentId", plan), 150, 0));
    }
    if (Set.of("question", "review", "session", "post").contains(i.kind)) {
      String child =
          i.kind.equals("session") ? "message" : i.kind.equals("post") ? "comment" : "reply";
      var rows =
          new ArrayList<>(st.mapper().list(a, Values.of("kind", child, "parentId", id), 100, 0));
      Collections.reverse(rows);
      result.put("children", rows);
    }
    if (i.kind.equals("post")) {
      result.put(
          "likes",
          st.db()
              .queryForObject(
                  "select count(*) from item where kind='like' and parent_id=? and not deleted",
                  Integer.class,
                  id));
      result.put(
          "liked",
          a.signedIn()
              ? st.db()
                  .queryForList(
                      "select id from item where unique_key=?",
                      Long.class,
                      "like:" + a.id() + ":" + id)
              : List.of());
    }
    if (a.is("SUPER")
        || a.admin()
        || a.id() == i.ownerId
        || Objects.equals(a.id(), i.assigneeId)
        || a.is("MANAGER") && Objects.equals(a.unitId(), i.unitId))
      result.put(
          "history",
          st.db()
              .queryForList(
                  "select"
                      + " l.action_name,l.prev_state,case when l.action_name='create' and l.next_state='成功' then"
                      + " coalesce((select t.prev_state from audit_log t where t.object_id=l.object_id"
                      + " and t.object_type=l.object_type and t.id>l.id and t.prev_state is not null"
                      + " order by t.id limit 1),?) else l.next_state end next_state,l.note,l.created_at,u.name,l.login_role,l.acting_role"
                      + " from audit_log l left join app_user u on u.id=l.actor_id where"
                      + " l.object_id=? and l.object_type=? order by l.id",
                  i.state, id,
                  i.kind));
    return result;
  }

  @PostMapping("/create/{kind}")
  Object create(@PathVariable String kind, @RequestBody Values v, HttpServletRequest r) {
    Actor a = accounts.current(r);
    return switch (kind) {
      case "species", "taxon" -> dir.maintain(a, kind, v, null);
      case "identify" -> know.identify(a, v);
      case "message" -> know.ask(a, v);
      default -> work.create(a, kind, v);
    };
  }

  @PostMapping("/edit/{id}")
  Object edit(@PathVariable long id, @RequestBody Values v, HttpServletRequest r) {
    Actor a = accounts.current(r);
    a.requireLogin();
    Item old = st.visible(a, id);
    if (Set.of("species", "taxon").contains(old.kind)) return dir.maintain(a, old.kind, v, id);
    return work.edit(a, id, v);
  }

  @PostMapping("/action/{id}/{cmd}")
  Object act(
      @PathVariable long id,
      @PathVariable String cmd,
      @RequestBody Values v,
      HttpServletRequest r) {
    return work.act(accounts.current(r), id, cmd, v);
  }

  @PostMapping("/account/{id}")
  Object account(@PathVariable long id, @RequestBody Values v, HttpServletRequest r) {
    accounts.authorize(accounts.current(r), id, v);
    return Map.of("ok", true);
  }

  @PostMapping("/remove/{kind}")
  Object remove(@PathVariable String kind, @RequestBody Values v, HttpServletRequest request) {
    Actor a = accounts.current(request);
    a.requireLogin();
    if (Set.of("species", "taxon", "unit", "article", "relation", "setting", "reference", "log", "account")
        .contains(kind)) a.require("ADMIN", "SUPER");
    List<Long> ids = v.ids("ids");
    Problem.check(!ids.isEmpty(), "请选择记录");
    List<Values> failed = new ArrayList<>();
    int done = 0;
    for (long id : ids) {
      try {
        switch (kind) {
          case "account" -> accounts.authorize(a, id, Values.of("active", false));
          case "log", "reference" -> {
            a.require("ADMIN", "SUPER");
            String q =
                kind.equals("log")
                    ? "update audit_log set archived=true where id=? and not archived"
                    : "update species_reference set archived=true where id=? and not archived";
            if (st.db().update(q, id) != 1) throw Problem.missing();
            if (kind.equals("reference")) AtlasEnrichment.afterArchive(st, id);
          }
          default -> st.remove(a, kind, id);
        }
        done++;
      } catch (Problem e) {
        failed.add(Values.of("id", id, "reason", e.getMessage()));
      }
    }
    st.audit()
        .event(
            a,
            "批量移出",
            kind,
            null,
            null,
            failed.isEmpty() ? "成功" : "部分失败",
            "成功 " + done + "，失败 " + failed.size() + " " + failed);
    return Values.of("success", done, "failed", failed);
  }

  @PostMapping("/upload")
  Object upload(@RequestParam("file") MultipartFile f, HttpServletRequest r) throws IOException {
    return media.upload(accounts.current(r), f);
  }

  @GetMapping("/file/{id}/original")
  ResponseEntity<Resource> original(@PathVariable long id, HttpServletRequest r) {
    return media.original(accounts.current(r), id);
  }

  @GetMapping("/file/{id}")
  ResponseEntity<Resource> file(@PathVariable long id, HttpServletRequest r) {
    return media.open(accounts.current(r), id);
  }
}
