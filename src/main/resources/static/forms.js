import { uploader } from "./upload.js";
import { bindSpeciesSearch } from "./views/species-search.js";
import * as U from "./ui.js";
import { mapView, boundaryEditor, locate, pointDistance, vertices } from "./maps.js";
const {
  api,
  html: h,
  ref,
  icon,
  go,
  head,
  setRoot,
  fields,
  submit,
  toast,
  item,
  btn,
  kv,
} = U;
const select = (k, n, list, required = false) => [
  k,
  n,
  "select",
  [["", "请选择"], ...list],
  required,
];
const text = (k, n, required = true) => [k, n, "text", [], required];
const area = (k, n, required = true) => [k, n, "textarea", [], required];
const pair = (rows) => rows.map((x) => [x.id, x.title || x.name]);
function pointDesigner(
  host,
  areaSelect,
  zoneSelect,
  categorySelect,
  model,
  ch,
) {
  let points = (model.points || []).map((p) => ({ ...p })),
    route = (model.route || []).map((p) => p.slice()),
    launch = model.launch || null,
    mode = "走查点",
    map;
  host.innerHTML =
    '<h2>走查点与巡查样线</h2><label>地图操作 <select data-mode><option>走查点</option><option>起降点</option><option>样线点</option></select></label><div data-map></div><div class="maptools"><button type="button" data-add>手工添加</button><button type="button" data-undo>撤销最后一点</button></div><div data-rows></div><label><input type="checkbox" data-use-scope> 指定区内执行边界</label><div data-scope hidden></div><div data-survey></div>';
  const scopeHost = host.querySelector("[data-scope]"),
    scopeFlag = host.querySelector("[data-use-scope]"),
    surveyHost = host.querySelector("[data-survey]");
  const scopeEditor = boundaryEditor(scopeHost, {
    boundary: model.executionBoundary,
  });
  scopeHost.querySelector("h2").textContent = "任务执行边界";
  scopeFlag.checked = Boolean(model.executionBoundary);
  scopeHost.hidden = !scopeFlag.checked;
  scopeFlag.onchange = () => (scopeHost.hidden = !scopeFlag.checked);
  const toggleSurvey = () => {
    surveyHost.hidden = categorySelect.value !== "无人机巡查";
  };
  categorySelect.addEventListener("change", toggleSurvey);
  toggleSurvey();
  let polygon = boundaryEditor(surveyHost, { boundary: model.survey });
  host.querySelector("[data-survey] h2").textContent = "无人机普查范围";
  const auto = document.createElement("div");
  auto.className = "panel";
  auto.innerHTML =
    '<h3>生成往返调查样线</h3><div class="filters"><label>间距（米）<input data-spacing type="number" min="10" max="10000" value="120"></label><label>航向（度）<input data-heading type="number" min="0" max="179" value="0"></label><label><input data-opt type="checkbox" checked> 比较18个方向，选最短样线</label><button type="button">生成样线</button></div><output></output>';
  surveyHost.append(auto);
  auto.querySelector("button").onclick = () =>
    U.safe(async () => {
      const chosen = polygon.get().boundary,
        fallback = scopeFlag.checked
          ? scopeEditor.get().boundary
          : region()?.details.boundary;
      const valid = chosen.type === "圆形" || chosen.points?.length >= 2;
      const boundary = valid ? chosen : fallback;
      if (!boundary) throw Error("请先选择作业区并划定普查范围");
      if (!valid) polygon.setBoundary(boundary);
      const data = await api("field/transects", {
        areaId: areaSelect.value,
        boundary,
        spacing: auto.querySelector("[data-spacing]").value,
        heading: auto.querySelector("[data-heading]").value,
        optimize: auto.querySelector("[data-opt]").checked,
      });
      route = data.route;
      update(true);
      auto.querySelector("output").textContent =
        "生成 " +
        route.length +
        " 个顶点 · 方向 " +
        data.heading +
        "° · 预计 " +
        data.meters +
        " 米";
    });
  function region() {
    return (
      ch.zones.find((z) => z.id === +zoneSelect.value) ||
      ch.areas.find((z) => z.id === +areaSelect.value)
    );
  }
  function update(fit = false) {
    let regionData = region(),
      pts = points.map((p, i) => ({
        xy: [+p.longitude, +p.latitude],
        label: p.name,
        edit: (xy) => {
          p.longitude = xy[0];
          p.latitude = xy[1];
          update();
        },
      }));
    route.forEach((p, i) =>
      pts.push({
        xy: p,
        label: "样线 " + (i + 1),
        color: "#96702f",
        edit: (c) => {
          route[i] = c;
          update();
        },
      }),
    );
    if (launch)
      pts.push({
        xy: launch,
        label: "起降点",
        color: "#944c2f",
        edit: (c) => {
          launch = c;
          update();
        },
      });
    const opt = {
      areas: regionData
        ? [{ name: regionData.title, geometry: regionData.details.boundary }]
        : [],
      points: pts,
      route,
      pick: add,
    };
    if (!map) map = mapView(host.querySelector("[data-map]"), opt);
    else map.update(opt, fit);
    const box = host.querySelector("[data-rows]");
    box.innerHTML =
      points
        .map(
          (p, i) =>
            '<div class="pointRow" data-index="' +
            i +
            '"><label>名称<input data-key="name" value="' +
            h(p.name) +
            '"></label>' +
            ["longitude", "latitude", "radius", "photos"]
              .map(
                (k, n) =>
                  "<label>" +
                  ["经度", "纬度", "半径 m", "最少照片"][n] +
                  '<input data-key="' +
                  k +
                  '" type="number" step="any" value="' +
                  h(p[k]) +
                  '"></label>',
              )
              .join("") +
            '<label><input data-key="required" type="checkbox" ' +
            (p.required ? "checked" : "") +
            '>必到</label><label>说明<input data-key="note" value="' +
            h(p.note || "") +
            '"></label></div>',
        )
        .join("") +
      (launch ? [["起降点", launch, -1]] : [])
        .concat(route.map((xy, i) => ["样线 " + (i + 1), xy, i]))
        .map(
          ([name, xy, i]) =>
            '<div class="pointRow" data-route="' +
            i +
            '">' +
            name +
            " " +
            [0, 1]
              .map(
                (k) =>
                  "<label>" +
                  ["经度", "纬度"][k] +
                  '<input type="number" step="any" data-coordinate="' +
                  k +
                  '" value="' +
                  xy[k] +
                  '"></label>',
              )
              .join("") +
            "</div>",
        )
        .join("");
    box.querySelectorAll("[data-index] input").forEach(
      (e) =>
        (e.onchange = () => {
          points[+e.closest("[data-index]").dataset.index][e.dataset.key] =
            e.type === "checkbox"
              ? e.checked
              : e.type === "number"
                ? +e.value
                : e.value;
          update(true);
        }),
    );
    box.querySelectorAll("[data-route] input").forEach(
      (e) =>
        (e.onchange = () => {
          let i = +e.closest("[data-route]").dataset.route;
          (i < 0 ? launch : route[i])[+e.dataset.coordinate] = +e.value;
          update(true);
        }),
    );
  }
  function add(p) {
    if (mode === "起降点") launch = p;
    else if (mode === "样线点") route.push(p);
    else
      points.push({
        name: "A" + String(points.length + 1).padStart(2, "0"),
        longitude: p[0],
        latitude: p[1],
        radius: 80,
        photos: 1,
        required: true,
      });
    update();
  }
  host.querySelector("[data-mode]").onchange = (e) => (mode = e.target.value);
  host.querySelector("[data-add]").onclick = () => {
    const r = region();
    add(r ? [+r.details.longitude, +r.details.latitude] : [116.31, 40.05]);
  };
  host.querySelector("[data-undo]").onclick = () => {
    if (mode === "起降点") launch = null;
    else if (mode === "样线点") route.pop();
    else points.pop();
    update();
  };
  function regionChanged() {
    update(true);
    if (region()) {
      polygon.base(region().details.boundary);
      scopeEditor.base(region().details.boundary);
    }
  }
  areaSelect.addEventListener("change", regionChanged);
  zoneSelect.addEventListener("change", regionChanged);
  update(true);
  return () => ({
    points,
    route,
    launch,
    survey:
      categorySelect.value === "无人机巡查" ? polygon.get().boundary : null,
    executionBoundary: scopeFlag.checked ? scopeEditor.get().boundary : null,
  });
}
export async function editor(kind, q, mark, old = null) {
  if (!U.who.id) {
    U.login();
    return;
  }
  const ch = await U.choices();
  let origin = null,
    task = null;
  if (q.identifyId) origin = (await api("item/" + Number(q.identifyId))).row;
  if (q.taskId) task = await api("item/" + Number(q.taskId));
  if (old && old.taskId && !task) task = await api("item/" + old.taskId);
  if (mark !== U.epoch) return;
  const key = old ? "编辑" : "新建",
    defaults = { ...(old || {}), ...((old || {}).details || {}), ...q };
  if (old && old.parentId && kind === "task") defaults.projectId = old.parentId;
  let defs = [text("title", "名称 / 标题"), area("body", "内容或说明", false)];
  let upload = false,
    multi = false;
  switch (kind) {
    case "question":
      defs = [
        text("title", "问题标题"),
        select(
          "category",
          "专业方向",
          ["动物", "植物", "声音", "其他"].map((x) => [x, x]),
        ),
        select("preferredExpert", "意向专家", pair(ch.experts)),
        text("observationId", "已有观察编号（可选）", false),
        area("body", "观察背景与疑问"),
      ];
      upload = true;
      multi = true;
      break;
    case "expertApplication":
      defs = [text("title", "专业方向"), area("body", "专业背景与申请说明")];
      upload = true;
      break;
    case "suggestion":
      defs = [text("speciesId", "物种编号"), area("body", "修改建议及依据")];
      break;
    case "sample":
      defs = [
        text("title", "样本名称"),
        select("speciesId", "关联物种（可暂不鉴定）", pair(ch.featured)),
      ];
      upload = true;
      break;
    case "relation":
      defs = [
        text("speciesId", "物种编号"),
        text("title", "关联实体名称"),
        text("category", "关系，例如栖息生境"),
        text("source", "资料来源"),
        area("body", "关系说明", false),
      ];
      break;
    case "setting":
      defs = [
        text("title", "服务配置名称"),
        area("body", "服务说明"),
        ["identifyEnabled", "启用本地识图 / 知音", "check"],
        ["chatEnabled", "启用离线知识检索", "check"],
      ];
      defaults.identifyEnabled = defaults.identifyEnabled !== false;
      defaults.chatEnabled = defaults.chatEnabled !== false;
      break;
    case "article":
      defs = [
        text("title", "标题"),
        select(
          "category",
          "栏目",
          ["科普文章", "公告", "问答指南", "林草资料"].map((x) => [x, x]),
        ),
        area("body", "正文"),
        text("source", "来源"),
        text("keywords", "检索词，用顿号分隔", false),
      ];
      break;
    case "species":
      defs = [
        text("title", "中文名"),
        text("latin", "学名"),
        text("parentId", "属节点编号"),
        select(
          "category",
          "类别",
          [
            ["动物", "动物"],
            ["植物", "植物"],
          ],
          true,
        ),
        text("habitat", "生境"),
        area("traits", "形态特征"),
        text("source", "来源"),
        area("body", "简介"),
      ];
      break;
    case "taxon":
      defs = [
        text("title", "中文名或分类名称"),
        text("latin", "学名"),
        select(
          "rank",
          "分类等级",
          ["界", "门", "纲", "目", "科", "属"].map((l) => [l, l]),
          true,
        ),
        text("parentId", "上级节点编号（根节点留空）", false),
        text("source", "来源"),
      ];
      break;
    case "project":
      defs = [
        text("title", "调查项目名称"),
        select("leaderId", "项目负责人", [], true),
        area("body", "项目目标"),
      ];
      break;
    case "area":
    case "zone":
      defs = [
        text("title", kind === "area" ? "作业区名称" : "分区名称"),
        ...(kind === "zone"
          ? [select("areaId", "所属作业区", pair(ch.areas), true)]
          : []),
        text("district", "行政区划"),
        text("habitat", "主要生境"),
        text("leader", "负责人"),
        text("targets", "重点动植物", false),
        area("body", "区域说明", false),
      ];
      break;
    case "task":
      defs = [
        text("title", "任务名称"),
        select("projectId", "调查项目", pair(ch.projects), true),
        select("areaId", "作业区", pair(ch.areas), true),
        select("zoneId", "执行分区（可选整个区域）", pair(ch.zones)),
        select(
          "category",
          "执行方式",
          [
            ["地面走查", "地面走查"],
            ["无人机巡查", "无人机巡查"],
          ],
          true,
        ),
        select("assigneeId", "执行人员", pair(ch.workers), true),
        select("speciesId", "目标物种（可待鉴定）", pair(ch.featured)),
        select("priority", "优先级", [
          ["常规", "常规"],
          ["优先", "优先"],
        ]),
        ["start", "起始日期", "date", [], true],
        ["end", "结束日期", "date", [], true],
        area("body", "调查目标"),
        text("requirements", "材料要求"),
        ["accuracy", "GPS 精度上限（米）", "number"],
        ["audioMin", "最低音频数", "number"],
      ];
      Object.assign(defaults, {
        category: defaults.category || "地面走查",
        accuracy: defaults.accuracy || 80,
        audioMin: defaults.audioMin || 0,
      });
      break;
    case "flight":
      defs = [
        text("title", "架次编号"),
        text("taskId", "任务编号"),
        ["start", "起飞时间", "datetime-local", [], true],
        ["end", "结束时间", "datetime-local", [], true],
        area("body", "架次总结"),
        text("reason", "异常情况", false),
      ];
      upload = true;
      multi = true;
      break;
    case "individual":
      defs = [
        text("title", "个体编号"),
        select(
          "speciesId",
          "动物物种",
          pair(ch.featured.filter((x) => x.category === "动物")),
          true,
        ),
        area("body", "个体辨认依据", false),
      ];
      upload = true;
      break;
    case "observation":
      defs = [
        text("title", "观察标题"),
        ["date", "观察日期", "date", [], true],
        select("speciesId", "物种（可留待鉴定）", pair(ch.featured)),
        text("tentative", "暂定名称", false),
        text("habitat", "观察生境"),
        ["quantity", "观察数量", "number", [], true],
        text("locationLabel", "可公开的位置范围", false),
        area("body", "行为特征与现场说明", false),
        select(
          "phenophase",
          "物候阶段（可选）",
          ["萌芽", "展叶", "开花", "结果", "变色", "落叶", "迁徙", "繁殖"].map(
            (x) => [x, x],
          ),
        ),
        ["publicRequested", "同意专家确认后公开此个人观察", "check"],
        ["draft", "保存为草稿", "check"],
      ];
      if (task)
        defs.push(
          select("pointId", "计划走查点", pair(task.points || []), true),
          select(
            "locationSource",
            "位置来源",
            ["手工", "地图", "GPS", "测试模拟"].map((x) => [x, x]),
            true,
          ),
          ["longitude", "经度 longitude", "number", [], true],
          ["latitude", "纬度 latitude", "number", [], true],
          area("reason", "人工修正或例外原因", false),
        );
      defaults.date = defaults.date || new Date().toLocaleDateString("sv-SE");
      defaults.quantity = defaults.quantity || 1;
      defaults.speciesId =
        defaults.speciesId || (origin && origin.speciesId) || "";
      if (old?.state === "需补正") defs = defs.filter(([name]) => name !== "draft");
      defaults.pointId = defaults.pointId || (old && old.parentId);
      upload = true;
      multi = true;
      break;
  }
  if (U.role("SUPER") && ["project", "area", "zone"].includes(kind))
    defs.push(select("unitId", "所属单位", pair(ch.units), true));
  setRoot(
    head(key + (U.names[kind] || kind)) +
      '<section class="formbox"><form id="editform"><div class="formgrid">' +
      fields(defs, defaults) +
      '</div><div id="spatial"></div><div id="upload"></div><div class="actions"><button type="submit" class="primary">' +
      (kind === "task" ? "保存任务草稿" : "保存") +
      '</button><button type="button" id="cancel">返回</button></div></form></section>',
  );
  const f = document.querySelector("#editform"),
    spatial = f.querySelector("#spatial");
  if (kind === "project") {
    const host = document.createElement("fieldset"),
      unit = f.elements.unitId,
      leader = f.elements.leaderId;
    const members = () => {
      const org = Number(unit?.value || U.who.unitId),
        leaders = ch.projectLeaders.filter((w) => w.unit_id === org);
      const preferred = Number(defaults.assigneeId || U.who.id);
      leader.textContent = "";
      leader.append(
        ...leaders.map(
          (w) => new Option(w.name, String(w.id), false, w.id === preferred),
        ),
      );
      host.innerHTML =
        "<legend>项目作业人员</legend>" +
        ch.workers
          .filter((w) => w.unit_id === org)
          .map(
            (w) =>
              '<label><input type="checkbox" data-member="' +
              w.id +
              '" ' +
              (!defaults.memberIds || defaults.memberIds.includes(w.id)
                ? "checked"
                : "") +
              "> " +
              h(w.name) +
              "</label> ",
          )
          .join("");
    };
    members();
    if (unit) unit.addEventListener("change", members);
    f.insertBefore(host, spatial);
  }
  f.querySelector("#cancel").onclick = () => history.back();
  let up,
    geometry,
    plan,
    fix = defaults.fix || null;
  if (kind === "observation" && task && f.elements.draft) {
    f.elements.draft.onchange = () => {
      f.elements.longitude.required = !f.elements.draft.checked;
      f.elements.latitude.required = !f.elements.draft.checked;
    };
  }
  if (f.elements.speciesId && f.elements.speciesId.tagName === "SELECT") {
    const opt = f.elements.speciesId;
    if (defaults.speciesId && ![...opt.options].some(o => +o.value === +defaults.speciesId))
      opt.add(new Option(old?.speciesName || ("物种 #" + defaults.speciesId), defaults.speciesId, true, true));
    bindSpeciesSearch(opt);
  }
  if (upload)
    up = uploader(f.querySelector("#upload"), {
      multiple: multi,
      existing:
        old?.files?.length ? old.files : old?.assetId ? [old.assetId] : origin ? [origin.assetId] : [],
    });
  if (["area", "zone"].includes(kind)) {
    geometry = boundaryEditor(spatial, defaults);
    if (kind === "zone")
      f.elements.areaId.onchange = () => {
        const a = ch.areas.find((x) => +f.elements.areaId.value === x.id);
        if (a) geometry.base(a.details.boundary);
      };
  }
  if (kind === "task")
    plan = pointDesigner(
      spatial,
      f.elements.areaId,
      f.elements.zoneId,
      f.elements.category,
      defaults,
      ch,
    );
  if (kind === "observation" && task) {
    const t = task.row;
    spatial.innerHTML =
      '<h2>现场定位</h2><div data-map></div><div class="maptools"><button type="button" id="getfix">获取 / 刷新 GPS</button><span class="meta" id="fixinfo">手工补位须说明原因</span></div><output id="pointdistance" aria-live="polite"></output>';
    function showDistance() {
      spatial.querySelector("#pointdistance").textContent = pointDistance(task.points || [], f.elements.pointId.value, fix);
    }
    f.elements.pointId.addEventListener("change", showDistance);
    showDistance();
    let map;
    function draw(fit = false) {
      let p = (task.points || []).map((x) => ({
        xy: [x.details.longitude, x.details.latitude],
        label: x.title,
      }));
      if (f.elements.longitude.value && f.elements.latitude.value)
        p.push({
          xy: [+f.elements.longitude.value, +f.elements.latitude.value],
          label: "采集位置",
          color: "#a45b2b",
          edit: pick,
        });
      const o = {
        points: p,
        areas: [{ name: t.title, geometry: t.details.boundary }],
        pick,
      };
      if (!map) map = mapView(spatial.querySelector("[data-map]"), o);
      else map.update(o, fit);
    }
    let polling, generation = 0;
    function stopTracking() { clearTimeout(polling); generation++; }
    window.addEventListener("hashchange", stopTracking, { once: true });
    function pick(xy) {
      stopTracking();
      f.elements.longitude.value = xy[0];
      f.elements.latitude.value = xy[1];
      f.elements.locationSource.value = "地图";
      draw();
    }
    ["longitude", "latitude"].forEach(
      (k) =>
        (f.elements[k].onchange = () => {
          stopTracking();
          f.elements.locationSource.value = "手工";
          draw(true);
        }),
    );
    const gpsButton = spatial.querySelector("#getfix");
    async function refreshFix(token, first) {
      let out = spatial.querySelector("#fixinfo");
      if (first) out.textContent = "正在定位…";
      gpsButton.disabled = true;
      try {
        const reading = await locate();
        if (!f.isConnected || token !== generation) return;
        fix = reading;
        showDistance();
        f.elements.longitude.value = fix.longitude;
        f.elements.latitude.value = fix.latitude;
        f.elements.locationSource.value = fix.source;
        out.textContent =
          fix.source +
          " · 精度 " +
          Math.round(fix.accuracy) +
          " 米 · " +
          U.date(fix.time);
        draw(first);
        polling = setTimeout(() => {
          if (f.isConnected && token === generation && !document.hidden) refreshFix(token, false);
        }, 10000);
      } catch (e) {
        if (f.isConnected && token === generation) out.textContent = e.message;
      } finally {
        gpsButton.disabled = false;
      }
    }
    f.elements.locationSource.addEventListener("change", stopTracking);
    gpsButton.onclick = () => { stopTracking(); refreshFix(generation, true); };
    draw();
  }
  submit(f, async (v) => {
    const body = { ...q, ...v };
    if (kind === "project")
      body.memberIds = Array.from(
        f.querySelectorAll("[data-member]:checked"),
        (n) => +n.dataset.member,
      );
    if (old) body.version = old.version;
    if (geometry) Object.assign(body, geometry.get());
    if (plan) Object.assign(body, plan());
    if (up) {
      const files = up.get();
      body.files = files;
      body.assetId = files[0] || null;
    }
    if (kind === "observation" && task) {
      body.taskId = task.row.id;
      body.fix = fix;
      body.crs = "WGS84";
    }
    if (kind === "sample" && !body.assetId && old) body.assetId = old.assetId;
    const path = old ? "edit/" + old.id : "create/" + kind;
    if (kind === "zone") {
      const { saveZone } = await import("./views/zone-overlap.js");
      return saveZone(path, body);
    }
    const res = await api(path, body);
    toast("记录已保存");
    go("item/" + res.id);
  });
}
