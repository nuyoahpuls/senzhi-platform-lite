import { loadTemplates, renderTemplate } from "./templates.js";
// 前端入口：按地址栏 hash 渲染页面。各页面实现见 views/ 与其他模块。
import { updateOverviewPage } from "./views/overview-samples.js";
import { shell } from "./navigation.js";
import { canEdit, redirectFor } from "./views/access.js";
import { fieldMap } from "./field-map.js";
import * as U from "./ui.js";
import {
  showList,
  showDetail,
  showOverview,
  showAtlas,
  showFieldResults,
} from "./browse.js";
import { editor } from "./forms.js";
import { identify } from "./identify-view.js";
import { chat } from "./chat-view.js";
import { auditDesk } from "./admin-audit.js";
import { home } from "./views/home.js";
import { workspace, profile } from "./views/account.js";
const { html: h, ref, head, setRoot, api, go, url, toast, names } = U;
const routeTemplates = {
  home: ["home"],
  workspace: ["account"],
  profile: ["account"],
  chat: ["chat"],
  audit: ["admin"],
  overview: ["admin", "field"],
  fieldmap: ["field"],
  fieldkit: ["field"],
  export: ["field"],
  individuals: ["identify", "records"],
  identify: ["identify"],
  atlas: ["atlas", "records"],
  community: ["community"],
  thread: ["community"],
  list: ["records", "community", "field"],
  item: ["records", "atlas", "identify", "field", "community"],
  new: ["editor", "field", "community"],
  edit: ["editor", "field", "community"],
};

async function render(event) {
  const { path, q } = U.route();
  // Legacy shared links used "user" for the account-management list.
  if (path === "list/user") {
    U.replaceRoute("list/account", q);
    return;
  }
  const destination = redirectFor(path, q);
  if (destination) {
    if (
      (destination[0] === "workspace" || destination[0] === "login") &&
      (path.startsWith("list/") || path === "overview")
    )
      toast(U.who.id ? "当前身份无权访问此管理页面" : "请登录有权限的账号");
    U.replaceRoute(...destination);
    return;
  }
  if (
    event?.type === "hashchange" &&
    path === "overview" &&
    updateOverviewPage(q)
  )
    return;
  const [part, arg] = path.split("/");
  if (part === "login" || part === "register" || part === "reset") {
    const qs = new URLSearchParams(q).toString();
    location.replace("/auth/" + part + (qs ? "?" + qs : ""));
    return;
  }
  const mark = U.tick();
  let titles = {
    home: "平台首页",
    atlas: "物种图鉴",
    workspace: "我的工作台",
    fieldmap: "野外作业地图",
    fieldkit: "离线采集与轨迹",
    individuals: "个体样本库",
    login: "登录",
    register: "注册",
    reset: "找回密码",
    profile: "个人资料",
    overview: "系统概览",
    audit: "统计与日志",
    chat: "知道问答",
    community: "观察社区",
    thread: "社区讨论",
    identify: arg === "audio" ? "知音" : "识图",
    item: "记录详情",
    new: "新建记录",
    edit: "编辑记录",
  };
  try {
    await loadTemplates("shared", ...(routeTemplates[part] || []));
  } catch (error) {
    if (mark !== U.epoch) return;
    const host =
      document.querySelector("#content") || document.querySelector("#shell");
    host.textContent = error.message;
    return;
  }
  if (mark !== U.epoch) return;
  shell(path, titles[part] || names[arg] || "森知");
  document.title = (titles[part] || names[arg] || "森知") + " · 森知";
  window.scrollTo(0, 0);
  try {
    switch (part) {
      case "fieldmap":
        await fieldMap(q, mark);
        break;
      case "fieldkit":
        await (await import("./field-kit.js")).fieldKit(q, mark);
        break;
      case "individuals":
        await (await import("./recognition.js")).individuals(mark);
        break;
      case "home":
        await home(mark);
        break;
      case "workspace":
        workspace();
        break;
      case "profile":
        profile();
        break;
      case "atlas":
        await showAtlas(q, mark);
        break;
      case "community":
        await (await import("./views/community/feed.js")).community(q, mark);
        break;
      case "thread":
        await (
          await import("./views/community/thread.js")
        ).thread(+arg, q, mark);
        break;
      case "list":
        if (
          !Object.prototype.hasOwnProperty.call(names, arg) &&
          !["like", "bookmark"].includes(arg)
        ) {
          setRoot(head("列表不存在") + ref("#home", "返回首页", "btn"));
          break;
        }
        if (arg === "post" && (q.mine || q.space !== "work")) {
          await (
            await import("./views/community/feed.js")
          ).community({ ...q, scope: q.mine ? "mine" : "public" }, mark);
          break;
        }
        await showList(arg, q, mark);
        break;
      case "item":
        await showDetail(+arg, q, mark);
        break;
      case "export":
        await showFieldResults(q, mark);
        break;
      case "audit":
        await auditDesk(q, mark);
        break;
      case "overview":
        await showOverview(q, mark);
        break;
      case "new":
        if (arg === "post")
          await (
            await import("./views/community/compose.js")
          ).composePost(null, q, mark);
        else await editor(arg, q, mark);
        break;
      case "edit": {
        const d = await api("item/" + Number(arg));
        if (mark !== U.epoch) return;
        if (!canEdit(d.row, d)) {
          U.replaceRoute(
            (d.row.kind === "post" ? "thread/" : "item/") + d.row.id,
          );
          return;
        }
        if (d.row.kind === "post") {
          (await import("./navigation.js")).detailNavigation(d.row);
          await (
            await import("./views/community/compose.js")
          ).composePost(d.row.id, q, mark);
        } else await editor(d.row.kind, q, mark, { ...d.row, files: d.files });
        break;
      }
      case "identify":
        await identify(arg, q, mark);
        break;
      case "chat":
        await chat(q, mark);
        break;
      default:
        go("home");
    }
  } catch (e) {
    if (mark !== U.epoch) return;
    setRoot(
      renderTemplate("shared/render-panel", {
        head: head("页面暂时无法打开"),
        message: h(e.message),
        ref: ref("#home", "返回首页", "btn"),
        id: !U.who.id
          ? ref(url("login", { next: path }), "登录", "primary")
          : "",
      }),
    );
    document.querySelector("#retry").onclick = render;
  }
}
document.querySelector(".skip")?.addEventListener("click", (event) => {
  event.preventDefault();
  document.getElementById("content")?.focus();
});
window.addEventListener("hashchange", render);
window.addEventListener("senzhi:refresh", render);
window.addEventListener("identitychange", () => {
  toast("会话已过期，请重新登录", true);
  render();
});
api("me")
  .then((a) => {
    U.user(a);
    render();
  })
  .catch(() => {
    if (
      !navigator.onLine &&
      localStorage.getItem("senzhi-field-owner") &&
      U.route().path !== "fieldkit"
    )
      go("fieldkit");
    else render();
  });

