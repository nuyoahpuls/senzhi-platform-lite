import { renderTemplate } from "../templates.js";
// 我的工作台与个人资料。
import * as U from "../ui.js";
import { workspaceGroups, scopedLink } from "../navigation.js";
const { html: h, ref, icon, api, head, setRoot, submit, toast, roles } = U;

// 工作台入口图标，按路由（不含查询参数）匹配
const ICONS = {
  "list/identify": "camera",
  individuals: "box",
  "list/observation": "pin",
  "list/favorite": "star",
  "list/session": "chat",
  "list/post": "users",
  "list/question": "help",
  "list/notice": "bell",
  profile: "user",
  "new/expertApplication": "award",
  "list/expertApplication": "award",
  "list/review": "check",
  "list/suggestion": "edit",
  fieldmap: "map",
  fieldkit: "route",
  "list/task": "list",
  "list/project": "folder",
  "list/area": "layers",
  "list/zone": "grid",
  "list/flight": "send",
  export: "download",
  "list/sample": "box",
  overview: "chart",
  "list/account": "users",
  "list/unit": "building",
  "list/taxon": "tree",
  atlas: "book",
  "list/relation": "link",
  "list/article": "file",
  "list/report": "flag",
  "list/setting": "sliders",
  "list/post?state=待审核": "check",
  "list/question?state=待分配": "send",
};
const iconFor = (path) => ICONS[path] || ICONS[path.split("?")[0]] || "file";

const tile = (href, label, name) =>
  renderTemplate("account/tile-entry", {
    href: h(href),
    icon: icon(name),
    label: h(label),
  });

export function workspace() {
  if (!U.who.id) {
    setRoot(
      renderTemplate("account/workspace-panel", {
        head: head("我的工作台"),
        lockIcon: icon("lock"),
        ref: ref(U.url("login", { next: "workspace" }), "登录", "primary"),
        ref2: ref("#register", "注册账号", "btn"),
      }),
    );
    return;
  }
  const actions =
    (U.role("SUPER") ? ref("#overview", "系统数据概览", "btn") : "") +
    (U.role("SUPER", "ADMIN")
      ? ref("#audit", "角色授权与日志", "primary")
      : "");
  const groups = workspaceGroups();
  setRoot(
    head(
      U.role("SUPER") ? "超级管理员工作台" : U.who.name + "的工作台",
      roles[U.who.role] + " · " + U.who.login,
      actions,
    ) +
      groups
        .map(([name, links], i) =>
          renderTemplate("account/workspace-workgroup", {
            name: h(name),
            links: links
              .map(([p, t]) => tile("#" + scopedLink(p), t, iconFor(p)))
              .join(""),
            i:
              i === 0 ? tile("/practice/observations", "观察手记", "note") : "",
          }),
        )
        .join(""),
  );
}

function deliveryPanel(box, d) {
  const channel = (label, live) =>
    renderTemplate("account/channel-status", {
      label,
      live: live ? "" : " idle",
      live2: live ? "已接入" : "沙箱模式",
    });
  const toggle = (name, label, hint, on) =>
    renderTemplate("account/toggle-settings-row", {
      label,
      hint,
      name,
      on: on ? " checked" : "",
      label2: label,
    });
  box.innerHTML = renderTemplate("account/delivery-panel-deliveryform", {
    channel: channel("邮件通道", d.emailLive),
    channel2: channel("短信通道", d.smsLive),
    toggle: toggle("email", "邮件通知", "发送到账号邮箱", d.pref.email_on),
    toggle2: toggle("sms", "短信通知", "发送到下方手机号码", d.pref.sms_on),
    length: d.events.length
      ? renderTemplate("account/delivery-panel-2", {
          events: d.events
            .map((e) =>
              renderTemplate("account/delivery-panel", {
                channel: e.channel === "email" ? "邮件" : "短信",
                title: h(e.title),
                status: h(e.status),
                touched: h(U.date(e.touched)),
              }),
            )
            .join(""),
        })
      : renderTemplate("account/delivery-panel-muted"),
  });
  U.fillForm(box.querySelector("form"), { phone: d.pref.phone });
  submit(box.querySelector("form"), async (v) => {
    await api("delivery", v);
    toast("通知设置已保存");
    U.refresh();
  });
}

export function profile() {
  if (!U.who.id) {
    U.login();
    return;
  }
  const me = U.who;
  setRoot(
    renderTemplate("account/profile-settings", {
      head: head(
        "个人资料",
        roles[me.role] + " · " + me.login,
        renderTemplate("account/profile-logout"),
      ),
      login: h(me.login),
      roles: h(roles[me.role]),
      ref: ref("#reset", "去重置", "btn"),
    }),
  );
  const form = document.querySelector("#profileform");
  U.fillForm(form, me);
  submit(form, async (v) => {
    U.user(await api("profile", v));
    toast("资料已保存");
    U.refresh();
  });
  document.querySelector("#logout").onclick = () => U.safe(U.signOut);
  const box = document.querySelector("#delivery");
  api("delivery")
    .then((d) => box.isConnected && deliveryPanel(box, d))
    .catch(
      (e) =>
        (box.innerHTML = renderTemplate("account/profile-error", {
          message: h(e.message),
        })),
    );
}
