// 我的工作台与个人资料。
import * as U from "../ui.js";
import { workspaceGroups, scopedLink } from "../navigation.js";
const { html: h, ref, icon, api, head, setRoot, submit, fields, toast, roles } = U;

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
  '<a class="entry" href="' +
  h(href) +
  '"><i>' +
  icon(name) +
  "</i><span><b>" +
  h(label) +
  "</b></span></a>";

export function workspace() {
  if (!U.who.id) {
    setRoot(
      head("我的工作台") +
        '<div class="panel empty-state">' +
        icon("lock") +
        "<h2>登录后使用工作台</h2><p>保存识别、观察、收藏与提问记录，处理与身份对应的业务。</p>" +
        '<div class="actions">' +
        ref(U.url("login", { next: "workspace" }), "登录", "primary") +
        ref("#register", "注册账号", "btn") +
        "</div></div>",
    );
    return;
  }
  const actions =
    (U.role("SUPER") ? ref("#overview", "系统数据概览", "btn") : "") +
    (U.role("SUPER", "ADMIN") ? ref("#audit", "角色授权与日志", "primary") : "");
  const groups = workspaceGroups();
  setRoot(
    head(
      U.role("SUPER") ? "超级管理员工作台" : U.who.name + "的工作台",
      roles[U.who.role] + " · " + U.who.login,
      actions,
    ) +
      groups
        .map(
          ([name, links], i) =>
            '<section class="workgroup"><div class="sectionhead"><h2>' +
            h(name) +
            "</h2></div>" +
            '<div class="entrygrid compact">' +
            links
              .map(([p, t]) => tile("#" + scopedLink(p), t, iconFor(p)))
              .join("") +
            (i === 0 ? tile("/practice/observations", "观察手记", "note") : "") +
            "</div></section>",
        )
        .join(""),
  );
}

function deliveryPanel(box, d) {
  const channel = (label, live) =>
    "<span>" +
    label +
    ' <span class="status' +
    (live ? "" : " idle") +
    '">' +
    (live ? "已接入" : "沙箱模式") +
    "</span></span>";
  const toggle = (name, label, hint, on) =>
    '<div class="settings-row"><span><b>' +
    label +
    "</b><small>" +
    hint +
    '</small></span><label class="switch"><input type="checkbox" name="' +
    name +
    '"' +
    (on ? " checked" : "") +
    ' aria-label="' +
    label +
    '"><span></span></label></div>';
  box.innerHTML =
    '<form id="deliveryform">' +
    '<div class="channel-state">' +
    channel("邮件通道", d.emailLive) +
    channel("短信通道", d.smsLive) +
    "</div>" +
    toggle("email", "邮件通知", "发送到账号邮箱", d.pref.email_on) +
    toggle("sms", "短信通知", "发送到下方手机号码", d.pref.sms_on) +
    fields([["phone", "手机号码", "tel"]], { phone: d.pref.phone }) +
    '<div class="actions"><button>保存通知设置</button></div></form>' +
    '<div class="delivery-log"><h3>最近投递</h3>' +
    (d.events.length
      ? '<table><thead><tr><th>渠道</th><th>通知</th><th>状态</th><th>时间</th></tr></thead><tbody>' +
        d.events
          .map(
            (e) =>
              "<tr><td>" +
              (e.channel === "email" ? "邮件" : "短信") +
              "</td><td>" +
              h(e.title) +
              "</td><td>" +
              h(e.status) +
              "</td><td>" +
              h(U.date(e.touched)) +
              "</td></tr>",
          )
          .join("") +
        "</tbody></table>"
      : '<p class="muted">暂无投递记录</p>') +
    "</div>";
  box.querySelector('[name="phone"]').placeholder = "请输入带国际区号的手机号";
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
    head(
      "个人资料",
      roles[me.role] + " · " + me.login,
      '<button type="button" id="logout">退出系统</button>',
    ) +
      '<div class="settings">' +
      '<section class="settings-block"><header><h2>基本资料</h2><p>姓名显示在页面右上角</p></header>' +
      '<div class="panel"><form id="profileform">' +
      '<dl class="settings-static"><div><dt>登录账号</dt><dd>' +
      h(me.login) +
      "</dd></div><div><dt>身份</dt><dd>" +
      h(roles[me.role]) +
      "</dd></div></dl>" +
      '<div class="formgrid">' +
      fields(
        [
          ["name", "显示姓名", "text", [], true],
          ["email", "邮箱", "email"],
        ],
        me,
      ) +
      '</div><div class="actions"><button class="primary">保存修改</button></div></form></div></section>' +
      '<section class="settings-block"><header><h2>通知</h2><p>站内通知始终开启</p></header>' +
      '<div class="panel" id="delivery"><div class="loading">正在读取…</div></div></section>' +
      '<section class="settings-block"><header><h2>密码</h2></header>' +
      '<div class="panel settings-row"><span><b>重置密码</b><small>使用注册时保存的恢复码设置新密码</small></span>' +
      ref("#reset", "去重置", "btn") +
      "</div></section></div>",
  );
  submit(document.querySelector("#profileform"), async (v) => {
    U.user(await api("profile", v));
    toast("资料已保存");
    U.refresh();
  });
  document.querySelector("#logout").onclick = () => U.safe(U.signOut);
  const box = document.querySelector("#delivery");
  api("delivery")
    .then((d) => box.isConnected && deliveryPanel(box, d))
    .catch((e) => (box.innerHTML = '<p class="error">' + h(e.message) + "</p>"));
}
