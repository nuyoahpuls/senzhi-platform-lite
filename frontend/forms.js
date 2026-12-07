import { renderTemplate } from "./templates.js";
import { uploader } from "./upload.js";
import { bindSpeciesSearch } from "./views/species-search.js";
import * as U from "./ui.js";
import {
  mapView,
  boundaryEditor,
  locate,
  pointDistance,
  vertices,
} from "./maps.js";
const {
  api,
  html: h,
  ref,
  icon,
  go,
  head,
  setRoot,
  submit,
  toast,
  modal,
  closeModal,
  safe,
  item,
  btn,
  kv,
} = U;

// 保存分区：若后端返回 409 重叠提示，弹窗让用户确认后附带 confirmOverlap=true 重新提交
async function saveZone(path, data) {
  try {
    const row = await api(path, data);
    closeModal();
    toast("分区已保存");
    go("item/" + row.id);
  } catch (error) {
    if (error.details?.code !== "zone_overlap") throw error;
    const { zones } = error.details;
    const dialog = modal(
      "确认分区重叠",
      "<p>拟保存的边界与以下分区有共同面积。</p><ul>" +
        zones.map((s) => "<li>" + h(s) + "</li>").join("") +
        '</ul><div class="actions"><button type="button" data-back>返回调整</button><button class="primary" type="button" data-confirm>确认重叠并保存</button></div>',
    );
    dialog.querySelector("[data-back]").onclick = closeModal;
    const confirm = dialog.querySelector("[data-confirm]");
    confirm.onclick = () =>
      safe(async () => {
        confirm.disabled = true;
        try {
          await saveZone(path, { ...data, confirmOverlap: true });
        } finally {
          confirm.disabled = false;
        }
      });
  }
}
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
  host.innerHTML = renderTemplate("editor/point-designer-maptools");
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
  auto.innerHTML = renderTemplate("editor/point-designer-filters");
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
        .map((p, i) =>
          renderTemplate("editor/update-point-row", {
            i,
            name: h(p.name),
            items: ["longitude", "latitude", "radius", "photos"]
              .map((k, n) =>
                renderTemplate("editor/update", {
                  items: ["经度", "纬度", "半径 m", "最少照片"][n],
                  k,
                  p: h(p[k]),
                }),
              )
              .join(""),
            required: p.required ? "checked" : "",
            note: h(p.note || ""),
          }),
        )
        .join("") +
      (launch ? [["起降点", launch, -1]] : [])
        .concat(route.map((xy, i) => ["样线 " + (i + 1), xy, i]))
        .map(([name, xy, i]) =>
          renderTemplate("editor/update-point-row-2", {
            i,
            name,
            items: [0, 1]
              .map((k) =>
                renderTemplate("editor/update-2", {
                  items: ["经度", "纬度"][k],
                  k,
                  xy: xy[k],
                }),
              )
              .join(""),
          }),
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
// 【页面：#new/* 与 #edit/* 通用表单】渲染并提交单位、项目、作业区、分区、任务、观察与架次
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
  const fieldKinds = new Set([
    "question",
    "expertApplication",
    "suggestion",
    "sample",
    "relation",
    "setting",
    "article",
    "species",
    "taxon",
    "project",
    "area",
    "zone",
    "task",
    "flight",
    "individual",
    "observation",
  ]);
  const formKind = fieldKinds.has(kind) ? kind.toLowerCase() : "default";
  const upload = [
    "question",
    "expertApplication",
    "sample",
    "flight",
    "individual",
    "observation",
  ].includes(kind);
  const multi = ["question", "flight", "observation"].includes(kind);
  if (kind === "setting") {
    defaults.identifyEnabled = defaults.identifyEnabled !== false;
    defaults.chatEnabled = defaults.chatEnabled !== false;
  } else if (kind === "task") {
    defaults.category ||= "地面走查";
    defaults.accuracy ||= 80;
    defaults.audioMin ||= 0;
  } else if (kind === "observation") {
    defaults.date ||= new Date().toLocaleDateString("sv-SE");
    defaults.quantity ||= 1;
    defaults.speciesId ||= origin?.speciesId || "";
    defaults.pointId ||= old?.parentId;
  }
  setRoot(
    renderTemplate("editor/edit-form", {
      head: head(key + (U.names[kind] || kind)),
      fields: renderTemplate("editor/" + formKind + "-fields"),
      saveLabel: kind === "task" ? "保存任务草稿" : "保存",
    }),
  );
  const f = document.querySelector("#editform"),
    spatial = f.querySelector("#spatial");
  if (!task)
    f.querySelectorAll("[data-task-field]").forEach((label) => label.remove());
  if (old?.state === "需补正") f.querySelector("[data-draft-field]")?.remove();
  if (!U.role("SUPER")) f.querySelector("[data-unit-field]")?.remove();
  for (const select of f.querySelectorAll("select[data-choices]")) {
    const source = select.dataset.choices;
    const rows =
      source === "points"
        ? task?.points || []
        : source === "animals"
          ? ch.featured.filter((row) => row.category === "动物")
          : ch[source];
    for (const row of rows)
      select.add(new Option(row.title || row.name, row.id));
  }
  U.fillForm(f, defaults);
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
      host.innerHTML = renderTemplate("editor/members-2", {
        workers: ch.workers
          .filter((w) => w.unit_id === org)
          .map((w) =>
            renderTemplate("editor/members", {
              id: w.id,
              memberIds:
                !defaults.memberIds || defaults.memberIds.includes(w.id)
                  ? "checked"
                  : "",
              name: h(w.name),
            }),
          )
          .join(""),
      });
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
    if (
      defaults.speciesId &&
      ![...opt.options].some((o) => +o.value === +defaults.speciesId)
    )
      opt.add(
        new Option(
          old?.speciesName || "物种 #" + defaults.speciesId,
          defaults.speciesId,
          true,
          true,
        ),
      );
    bindSpeciesSearch(opt);
  }
  if (upload)
    up = uploader(f.querySelector("#upload"), {
      multiple: multi,
      existing: old?.files?.length
        ? old.files
        : old?.assetId
          ? [old.assetId]
          : origin
            ? [origin.assetId]
            : [],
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
    spatial.innerHTML = renderTemplate("editor/editor-maptools");
    function showDistance() {
      spatial.querySelector("#pointdistance").textContent = pointDistance(
        task.points || [],
        f.elements.pointId.value,
        fix,
      );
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
    let polling,
      generation = 0;
    function stopTracking() {
      clearTimeout(polling);
      generation++;
    }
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
          if (f.isConnected && token === generation && !document.hidden)
            refreshFix(token, false);
        }, 10000);
      } catch (e) {
        if (f.isConnected && token === generation) out.textContent = e.message;
      } finally {
        gpsButton.disabled = false;
      }
    }
    f.elements.locationSource.addEventListener("change", stopTracking);
    gpsButton.onclick = () => {
      stopTracking();
      refreshFix(generation, true);
    };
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
      return saveZone(path, body);
    }
    const res = await api(path, body);
    toast("记录已保存");
    go("item/" + res.id);
  });
}
