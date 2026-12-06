import * as U from "./ui.js";
import { mapView, locate } from "./maps.js";
export async function fieldMap(q, mark) {
  const allowed = U.role("WORKER", "MANAGER", "SUPER");
  const work = allowed && q.space === "work";
  const [regions, choices] = await Promise.all([
    U.api("map/regions"),
    work ? U.choices() : null,
  ]);
  if (mark !== U.epoch) return;
  U.setRoot(
    U.head(
      "野外作业地图",
      work
        ? "选择作业区查看任务。"
        : "按地区查看公开观察，或点“定位到我”查看当前位置。",
    ) +
      '<div class="field-layout"><section class="panel"><div id="fieldcanvas"></div></section><section class="panel field-info"><h2>' +
      (work ? "授权作业区" : "公开观察分布") +
      '</h2><div id="maplocations"></div><hr><h2>地图定位</h2><label>经度 longitude<input type="number" step="any" min="-180" max="180" id="maplng"></label><label>纬度 latitude<input type="number" step="any" min="-90" max="90" id="maplat"></label><div class="actions"><button id="setposition">按坐标定位</button><button class="primary" id="devicefix">定位到我</button></div><output id="positioninfo" aria-live="polite">WGS84 十进制度</output><div class="actions">' +
      (work
        ? U.ref("#list/task?space=work", "我的调查任务", "btn") +
          U.ref("#fieldkit?space=work", "离线采集与轨迹", "btn")
        : allowed
          ? U.ref("#fieldmap?space=work", "进入授权作业地图", "btn")
          : !U.who.id
            ? U.ref(
                "#login?next=fieldmap%3Fspace%3Dwork",
                "登录野外工作台",
                "btn",
              )
            : "") +
      U.ref("/api/android.apk", "安卓定位 App", "btn") +
      (window.isSecureContext
        ? ""
        : U.ref("http://127.0.0.1:18691/#fieldmap", "电脑定位入口", "btn")) +
      "</div>" +
      (window.isSecureContext
        ? ""
        : '<details class="section"><summary>首次在电脑上启用定位</summary><p>安装 JDK 21 后，下载本机入口，在文件所在目录运行 <code>java PortalGateway.java</code>，保持窗口打开，再点击“电脑定位入口”。浏览器会单独申请位置权限。</p>' +
          U.ref("/api/desktop-location.java", "下载本机入口源码") +
          "</details>") +
      "</section></div>",
  );
  const host = document.querySelector("#fieldcanvas"),
    list = document.querySelector("#maplocations"),
    info = document.querySelector("#positioninfo"),
    lng = document.querySelector("#maplng"),
    lat = document.querySelector("#maplat");
  const areas = work
    ? choices.areas.map((a) => ({
        name: a.title,
        geometry: a.details.boundary,
        pick: () => U.go("item/" + a.id, { space: "work" }),
      }))
    : [];
  const points = work
    ? choices.areas.map((a) => ({
        xy: [+a.details.longitude, +a.details.latitude],
        label: a.title,
        pick: () => U.go("item/" + a.id, { space: "work" }),
      }))
    : regions
        .filter((r) => r.xy)
        .map((r) => ({
          xy: r.xy,
          label: r.label + " · " + r.count + " 条",
          pick: () => {
            info.textContent =
              r.label +
              "，共 " +
              r.count +
              " 条公开观察。地图标记为地区中心。";
          },
        }));
  let cursor;
  const update = (xy, source, zoom = true) => {
    if (
      xy.some((n) => !Number.isFinite(n)) ||
      Math.abs(xy[0]) > 180 ||
      Math.abs(xy[1]) > 90
    )
      throw Error("请输入有效的 WGS84 经纬度");
    lng.value = xy[0].toFixed(6);
    lat.value = xy[1].toFixed(6);
    cursor = {
      xy,
      label: source.split(" · ")[0],
      color: "#b16736",
      edit: (p) => update(p, "地图选点", false),
    };
    map.update({ points: [...points, cursor] });
    if (zoom) map.focus(xy, 0.032);
    info.textContent = source + " · " + lng.value + "°, " + lat.value + "°";
  };
  const map = mapView(host, {
    areas,
    points,
    pick: (p) => update(p, "地图选点", false),
    minWidth: work ? 0.035 : 0.55,
  });
  if (work)
    list.innerHTML =
      choices.areas
        .map(
          (a) =>
            '<div class="line">' +
            U.ref(U.url("item/" + a.id, { space: "work" }), a.title) +
            "</div>",
        )
        .join("") || "当前账号暂无授权作业区。";
  else
    list.innerHTML =
      regions
        .map(
          (r) =>
            '<div class="line">' +
            U.html(r.label) +
            " <strong>" +
            r.count +
            "</strong> 条</div>",
        )
        .join("") || "暂无公开观察。";
  document.querySelector("#setposition").onclick = () =>
    U.safe(() => {
      if (!lng.value || !lat.value) throw Error("请填写经度和纬度");
      update([+lng.value, +lat.value], "手工输入");
    });
  document.querySelector("#devicefix").onclick = async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    info.textContent = "正在向设备请求位置…";
    try {
      const f = await locate();
      update(
        [f.longitude, f.latitude],
        f.source +
          " · 精度 " +
          Math.round(f.accuracy) +
          " 米 · " +
          U.date(f.time),
      );
    } catch (err) {
      info.textContent = err.message;
    } finally {
      b.disabled = false;
    }
  };
}
