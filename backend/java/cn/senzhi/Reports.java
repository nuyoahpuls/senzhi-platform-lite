package cn.senzhi;

import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class Reports {
  final Store st;
  final NamedParameterJdbcTemplate sql;

  Reports(Store st) {
    this.st = st;
    sql = new NamedParameterJdbcTemplate(st.db());
  }

  Values home() {
    var counts =
        st.db()
            .queryForMap(
                "select (select count(*) from directory_entry d join item i on d.id=i.id where"
                    + " d.tax_rank='种' and not i.deleted) species,(select count(*) from item where"
                    + " kind='taxon' and not deleted) taxa,(select count(*) from species_reference"
                    + " where not archived and species_id not in (select id from item where"
                    + " kind='species' and deleted)) refs,(select count(*) from item where"
                    + " kind='sample' and public_view and not deleted and asset_id in (select asset_id from local_media)) samples");
    var top =
        st.db()
            .queryForList(
                "select i.id from item i join asset f on f.id=i.asset_id where i.kind='species'"
                    + " and i.public_view and not i.deleted and exists(select 1 from local_media lm where lm.asset_id=f.id) order by i.updated_at desc,i.id limit 8",
                Long.class);
    return Values.of(
        "counts",
        counts,
        "species",
        top.stream().map(id -> {
          Item item = st.mapper().one(id);
          Values details = item.getDetails();
          details.put(
              "photoCredit",
              st.db().queryForObject("select credit from asset where id=?", String.class, item.assetId));
          item.details(details);
          return item;
        }).toList(),
        "posts",
        st.mapper().list(Actor.guest(), Values.of("kind", "post"), 3, 0),
        "articles",
        st.mapper().list(Actor.guest(), Values.of("kind", "article", "category", "问答指南"), 4, 0),
        "questions",
        st.mapper().list(Actor.guest(), Values.of("kind", "question"), 3, 0));
  }

  String where(Values p, String alias, boolean speciesGroup) {
    String w = " and not " + alias + ".deleted ";
    for (String[] f :
        new String[][] {
          {"unitId", "unit_id"},
          {"areaId", "area_id"},
          {"taskId", "task_id"},
          {"ownerId", "owner_id"},
          {"speciesId", "species_id"}
        })
      if (p.containsKey(f[0])) {
        if (Set.of("unitId", "areaId", "taskId").contains(f[0]))
          w +=
              " and ("
                  + alias
                  + "."
                  + f[1]
                  + "=:"
                  + f[0]
                  + " or ("
                  + alias
                  + ".kind='sample' and exists(select 1 from sample_context sc where sc.sample_id="
                  + alias
                  + ".id and sc."
                  + f[1]
                  + "=:"
                  + f[0]
                  + ")))";
        else w += " and " + alias + "." + f[1] + "=:" + f[0];
      }
    if (p.containsKey("since")) w += " and " + alias + ".created_at>=cast(:since as date)";
    if (p.containsKey("until"))
      w += " and " + alias + ".created_at<dateadd(day,1,cast(:until as date))";
    if (speciesGroup && p.containsKey("groupName"))
      w +=
          " and "
              + alias
              + ".species_id in (select id from item where kind='species' and category=:groupName"
              + " and not deleted)";
    return w;
  }

  List<Values> mapObservations(Values filters) {
    var records =
        sql.queryForList(
            "select i.id,i.title,i.area_id,s.title as species,cast(i.attrs as varchar) as data from"
                + " item i left join item s on s.id=i.species_id where i.kind='observation' and"
                + " i.area_id is not null"
                + where(filters, "i", true)
                + " order by i.id",
            filters);
    var points = new ArrayList<Values>();
    for (var row : records) {
      Values data = Values.parse((String) row.get("data"));
      if (data.get("longitude") == null || data.get("latitude") == null) continue;
      points.add(
          Values.of(
              "id",
              row.get("id"),
              "title",
              row.get("title"),
              "areaId",
              row.get("area_id"),
              "species",
              row.get("species"),
              "longitude",
              data.get("longitude"),
              "latitude",
              data.get("latitude"),
              "source",
              data.get("locationSource"),
              "fix",
              data.get("fix"),
              "planVersion",
              data.get("planVersion")));
    }
    return points;
  }

  private Values overviewFilters(Actor a, Values v) {
    a.require("SUPER", "MANAGER");
    Values p = st.filters(v);
    if (a.is("MANAGER")) p.put("unitId", a.unitId());
    return p;
  }

  private boolean scoped(Values p) {
    return List.of("unitId", "areaId", "since", "until").stream().anyMatch(p::containsKey);
  }

  private String speciesScope(Values p, String w) {
    String species = " from item s where s.kind='species' and not s.deleted ";
    if (scoped(p))
      species +=
          " and exists(select 1 from item i where i.kind in ('sample','observation') and"
              + " i.species_id=s.id"
              + w
              + ")";
    if (p.containsKey("groupName")) species += " and s.category=:groupName";
    return species;
  }

  private Values samplePage(Values v, Values p, String w, String species, long n) {
    int size = v.integer("size", 8, 1, 100);
    int page =
        Math.min(v.integer("page", 1, 1, 1000000), Math.max(1, (int) ((n + size - 1) / size)));
    p.put("size", size);
    p.put("offset", (page - 1) * size);
    String media =
        "(select count(distinct i.id) from item i where i.kind='sample' and i.species_id=s.id and"
            + " i.category=";
    var detail =
        sql.queryForList(
            "select s.id,s.title,s.category,"
                + media
                + "'图像'"
                + w
                + ") images,"
                + media
                + "'音频'"
                + w
                + ") sounds"
                + species
                + " order by case when s.asset_id is null then 1 else 0 end,s.id limit :size offset"
                + " :offset",
            p);
    return Values.of("rows", detail, "total", n, "size", size, "page", page);
  }

  Values overviewSamples(Actor a, Values v) {
    Values p = overviewFilters(a, v);
    String w = where(p, "i", true), species = speciesScope(p, w);
    long total = sql.queryForObject("select count(*)" + species, p, Long.class);
    return samplePage(v, p, w, species, total);
  }

  Values overview(Actor a, Values v) {
    Values p = overviewFilters(a, v);
    String w = where(p, "i", true), wt = where(p, "i", false);
    String species = speciesScope(p, w);
    boolean scoped = scoped(p);
    String area = " from item i where i.kind='area' and not i.deleted";
    if (p.containsKey("unitId")) area += " and i.unit_id=:unitId";
    if (p.containsKey("areaId")) area += " and i.id=:areaId";
    if (scoped && (p.containsKey("since") || p.containsKey("until") || p.containsKey("groupName")))
      area +=
          " and exists(select 1 from item z where z.kind in ('task','sample','observation') and"
              + " z.area_id=i.id"
              + where(p, "z", true)
              + ")";
    var areas =
        sql.queryForList(
            "select i.id,i.title,cast(i.attrs as varchar) attrs" + area + " order by i.id", p);
    for (var ar : areas) {
      long id = ((Number) ar.get("id")).longValue();
      Values d = Values.parse(ar.remove("attrs").toString());
      ar.put("geometry", d.get("boundary"));
      ar.put("lng", d.get("longitude"));
      ar.put("lat", d.get("latitude"));
      Values local = new Values(p);
      local.put("mapArea", id);
      ar.put(
          "observations",
          sql.queryForObject(
              "select count(distinct i.id) from item i where i.kind='observation' and"
                  + " i.area_id=:mapArea"
                  + w,
              local,
              Long.class));
    }
    var groups =
        sql.queryForList(
            "select s.category label,count(distinct s.id) amount"
                + species
                + " group by s.category",
            p);
    var statuses =
        sql.queryForList(
            "select i.state label,count(distinct i.id) amount from item i where i.kind='task'"
                + w
                + " group by i.state",
            p);
    var totals = new LinkedHashMap<String, Object>();
    totals.put(
        "species", sql.queryForObject("select count(distinct s.id)" + species, p, Long.class));
    totals.put("areas", areas.size());
    for (String k : List.of("observation", "sample", "task", "zone", "point"))
      totals.put(
          k,
          sql.queryForObject(
              "select count(distinct i.id) from item i where i.kind='"
                  + k
                  + "'"
                  + (Set.of("zone", "point").contains(k) ? wt : w),
              p,
              Long.class));
    totals.putAll(
        sql.queryForMap(
            "select count(distinct case when i.category='图像' then i.id end) images, count(distinct"
                + " case when i.category='音频' then i.id end) sounds from item i where"
                + " i.kind='sample'"
                + w,
            p));
    totals.put(
        "approved",
        sql.queryForObject(
            "select count(distinct i.id) from item i where i.kind='observation' and i.state='已通过'"
                + w,
            p,
            Long.class));
    totals.put(
        "routes",
        sql.queryForObject(
            "select count(distinct i.id) from item i where i.kind='task' and i.category='无人机巡查'"
                + w,
            p,
            Long.class));
    String eligible =
        " from item i where i.kind in"
            + " ('task','observation','sample','question','post','review','expertApplication','suggestion','report')"
            + w;
    boolean activityFilter =
        List.of("areaId", "groupName", "since", "until").stream().anyMatch(p::containsKey);
    String unitScope = p.containsKey("unitId") ? " and u.id=:unitId" : "";
    String userScope = p.containsKey("unitId") ? " and a.unit_id=:unitId" : "";
    if (activityFilter) {
      unitScope += " and exists(select 1" + eligible + " and i.unit_id=u.id)";
      userScope +=
          " and exists(select 1" + eligible + " and (i.owner_id=a.id or i.assignee_id=a.id))";
    }
    totals.put(
        "units",
        sql.queryForObject(
            "select count(*) from item u where u.kind='unit' and not u.deleted" + unitScope,
            p,
            Long.class));
    totals.put(
        "users",
        sql.queryForObject(
            "select count(*) from app_user a where a.active" + userScope, p, Long.class));
    var activity =
        sql.queryForMap(
            "select count(case when i.kind='post' then 1 end) posts, count(case when"
                + " i.kind='question' then 1 end) questions, count(case when (i.kind in"
                + " ('post','expertApplication','suggestion','report','observation') and i.state in"
                + " ('待审核','待复核','待处理')) or (i.kind='question' and i.state='待分配') or (i.kind='task'"
                + " and i.state='待验收') then 1 end) pending"
                + eligible,
            p);
    totals.putAll(activity);
    Values samples = samplePage(v, p, w, species, ((Number) totals.get("species")).longValue());
    long unknown =
        sql.queryForObject(
            "select count(distinct i.id) from item i where i.kind='sample' and i.species_id is null"
                + w,
            p,
            Long.class);
    samples.putAll(Values.of(
        "totals",
        totals,
        "groups",
        groups,
        "states",
        statuses,
        "areas",
        areas,
        "positions",
        mapObservations(p),
        "unknown",
        unknown,
        "time",
        Instant.now()));
    return samples;
  }

  List<Map<String, Object>> fieldRows(Actor a, Values v) {
    a.require("MANAGER", "SUPER", "WORKER");
    Values p = st.filters(v);
    if (!a.is("SUPER")) p.put("unitId", a.unitId());
    String w = " where not i.deleted and not t.deleted ";
    if (a.is("WORKER")) {
      p.put("uid", a.id());
      w += " and t.assignee_id=:uid";
    }
    for (String[] f :
        new String[][] {
          {"unitId", "t.unit_id"},
          {"taskId", "t.id"},
          {"ownerId", "i.owner_id"}
        }) if (p.containsKey(f[0])) w += " and " + f[1] + "=:" + f[0];
    if (p.containsKey("since")) w += " and i.created_at>=cast(:since as date)";
    if (p.containsKey("until")) w += " and i.created_at<dateadd(day,1,cast(:until as date))";
    if (p.containsKey("speciesId"))
      w +=
          " and (i.species_id=:speciesId or (i.kind='task' and exists(select 1 from item o where"
              + " o.task_id=t.id and o.species_id=:speciesId and not o.deleted)))";
    if (!v.str("kindFilter").isEmpty()) {
      p.put("kindFilter", v.str("kindFilter"));
      w += " and i.kind=:kindFilter";
    }
    String source = """
        (
          select id iid, id tid, id origin
          from item
          where kind='task'
          union all
          select id, task_id, id
          from item
          where kind in ('point','observation','flight','track') and task_id is not null
          union all
          select sample_id, task_id, source_id
          from sample_context
          where task_id is not null
          union all
          select sm.id, sm.task_id, sm.parent_id
          from item sm
          where sm.kind='sample' and sm.task_id is not null
            and not exists (
              select 1 from sample_context sc
              where sc.sample_id=sm.id and sc.task_id=sm.task_id
            )
        ) link
        """;
    var rows = sql.queryForList(
        "select i.id,i.title,i.kind,i.state,cast(i.attrs as varchar) attrs,i.asset_id,t.id tid,t.title task,"
        + " t.category method,t.area_id,t.assignee_id worker_id,u.name worker,s.title species,"
        + " orig.kind origin_kind,orig.parent_id origin_parent,cast(orig.attrs as varchar) origin_attrs,"
        + " ancestor.parent_id point_plan from " + source
        + " join item i on link.iid=i.id join item t on t.id=link.tid left join item orig on orig.id=link.origin"
        + " left join item ancestor on ancestor.id=orig.parent_id and ancestor.kind='point'"
        + " left join item s on s.id=i.species_id left join app_user u on u.id=t.assignee_id"
        + w + " order by t.id,i.id,link.origin", p);
    if (rows.isEmpty()) return rows;
    var tasks = rows.stream().map(row -> row.get("tid")).distinct().toList();
    var plans = new HashMap<Long,Values>();
    sql.query("select id,cast(attrs as varchar) attrs from item where kind='plan' and task_id in (:ids)",
        Map.of("ids", tasks), (org.springframework.jdbc.core.RowCallbackHandler) rs ->
            plans.put(rs.getLong("id"), Values.parse(rs.getString("attrs"))));
    var workers = new HashMap<Long,String>();
    var seen = new HashSet<List<Object>>();
    var result = new ArrayList<Map<String,Object>>();
    for (var row : rows) {
      String data = (String) row.remove("origin_attrs");
      Values origin = data == null ? new Values() : Values.parse(data);
      Object kind = row.remove("origin_kind"), parent = row.remove("origin_parent"), pointPlan = row.remove("point_plan");
      Long id = origin.id("planId");
      if (Set.of("point","flight","track").contains(Objects.toString(kind,""))) id = (Long) parent;
      if (id == null && pointPlan != null) id = (Long) pointPlan;
      boolean task = "task".equals(row.get("kind"));
      Values scope = task ? origin : plans.getOrDefault(id == null ? -1L : id, origin);
      row.put("plan_version", scope.get("planVersion"));
      row.put("zone_id", scope.id("zoneId"));
      if (!task && scope.id("areaId") != null) row.put("area_id", scope.id("areaId"));
      if (!task && !scope.str("category").isEmpty()) row.put("method", scope.str("category"));
      if (!task && scope.id("assigneeId") != null) {
        long worker = scope.requireId("assigneeId");
        row.put("worker_id", worker);
        row.put("worker", workers.computeIfAbsent(worker, k ->
            st.db().queryForObject("select name from app_user where id=?",String.class,k)));
      }
      if (a.is("WORKER") && !Objects.equals(row.get("worker_id"), a.id())) continue;
      if (v.id("workerId") != null && !Objects.equals(v.id("workerId"),row.get("worker_id"))) continue;
      if (v.id("areaId") != null && !Objects.equals(v.id("areaId"),row.get("area_id"))) continue;
      if (v.id("zoneId") != null && !Objects.equals(v.id("zoneId"),row.get("zone_id"))) continue;
      if (!v.str("method").isEmpty() && !v.str("method").equals(row.get("method"))) continue;
      if (seen.add(Arrays.asList(row.get("tid"), row.get("id"), row.get("plan_version")))) result.add(row);
    }
    return result;
  }

  Values areaMap(Actor a, long areaId) {
    a.require("MANAGER", "WORKER", "SUPER");
    Item area = st.visible(a, areaId, "area");
    if (!a.is("SUPER") && !Objects.equals(a.unitId(), area.unitId)) throw Problem.forbidden();
    var zones = new ArrayList<Item>();
    var tasks = new ArrayList<Item>();
    for (String kind : List.of("zone","task")) {
      var target = "zone".equals(kind) ? zones : tasks;
      for (int offset = 0; ; offset += 100) {
        var page = st.mapper().list(a, Values.of("kind",kind,"areaId",areaId),100,offset);
        target.addAll(page);
        if (page.size() < 100) break;
      }
    }
    var layers = new ArrayList<Values>();
    for (var row : fieldRows(a, Values.of("areaId",areaId))) {
      if (!Set.of("point","sample").contains(row.get("kind"))) continue;
      Values attrs = Values.parse(row.get("attrs").toString());
      layers.add(Values.of("kind",row.get("kind"), "id",row.get("id"), "title",row.get("title"),
          "taskId",row.get("tid"), "zoneId",row.get("zone_id"), "version",row.get("plan_version"),
          "longitude",attrs.get("longitude"), "latitude",attrs.get("latitude")));
    }
    return Values.of("area",area,"zones",zones,"tasks",tasks,"layers",layers);
  }

  Values fieldSummary(Actor a, Values v) {
    var rows = fieldRows(a, v);
    Map<String, Set<Long>> counted = new LinkedHashMap<>();
    for (var row : rows)
      counted
          .computeIfAbsent((String) row.get("kind"), k -> new HashSet<>())
          .add(((Number) row.get("id")).longValue());
    var totals = new LinkedHashMap<String, Integer>();
    counted.forEach((key, ids) -> totals.put(key, ids.size()));
    int size = v.integer("size", 10, 1, 100),
        page =
            Math.min(
                v.integer("page", 1, 1, 1000000), Math.max(1, (rows.size() + size - 1) / size));
    var pageRows = rows.subList((page - 1) * size, Math.min(page * size, rows.size()));
    for (var row : pageRows) {
      row.remove("attrs");
      row.remove("worker_id");
      row.put("canRemove", st.canRemoveFromList(a, st.raw(((Number)row.get("id")).longValue())));
    }
    return Values.of(
        "rows", pageRows, "counts", totals, "total", rows.size(), "page", page, "size", size);
  }

  String export(Actor a, Values v) {
    var rows = fieldRows(a, v);
    StringBuilder out =
        new StringBuilder(
            "\ufeff任务编号,任务,执行方式,执行人员,类型,编号,记录,状态,作业区,分区,物种,计划版本,经度,纬度,坐标系,来源,实测经度,实测纬度,定位时间,精度米,距计划点米,例外,媒体编号,轨迹点数,轨迹长度米,最大偏离米,越界点数,轨迹坐标序列,架次\r\n");
    for (var r : rows) {
      Values d = Values.parse(r.get("attrs").toString());
      Map<?, ?> fix = d.get("fix") instanceof Map<?, ?> f ? f : Map.of();
      List<Object> fields =
          Arrays.asList(
              r.get("tid"),
              r.get("task"),
              r.get("method"),
              r.get("worker"),
              r.get("kind"),
              r.get("id"),
              r.get("title"),
              r.get("state"),
              r.get("area_id"),
              r.get("zone_id"),
              r.get("species"),
              r.get("plan_version"),
              cn.senzhi.field.CoordinateCsv.decimal(d.get("longitude")),
              cn.senzhi.field.CoordinateCsv.decimal(d.get("latitude")),
              "WGS84",
              d.getOrDefault(
                  "locationSource",
                  d.getOrDefault("source", r.get("kind").equals("point") ? "计划" : "")),
              cn.senzhi.field.CoordinateCsv.decimal(fix.get("longitude")),
              cn.senzhi.field.CoordinateCsv.decimal(fix.get("latitude")),
              fix.get("time"),
              fix.get("accuracy"),
              d.get("distance"),
              d.get("exceptionReason"),
              r.get("asset_id"),
              d.get("pointCount"),
              d.get("distanceMeters"),
              d.get("maxDeviation"),
              d.get("outsidePoints"),
              r.get("kind").equals("track")
                  ? cn.senzhi.field.CoordinateCsv.route(d.get("route"))
                  : null,
              d.get("flightId"));
      out.append(String.join(",", fields.stream().map(Reports::csv).toList())).append("\r\n");
    }
    return out.toString();
  }

  static String csv(Object v) {
    String s = Objects.toString(v, "");
    if (s.matches("^[=+@\\t\\r].*") || s.matches("^-[^0-9].*")) s = "'" + s;
    return "\"" + s.replace("\"", "\"\"") + "\"";
  }
}
