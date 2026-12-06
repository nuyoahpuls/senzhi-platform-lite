import * as U from "./ui.js";
import { atlasManagement } from "./views/access.js";
import { refreshNoticeBadge } from "./views/notice-badge.js";
export function workspaceGroups() {
  const groups = [
    [
      "我的记录",
      [
        ["list/identify?mine=true", "识别历史"],
        ["individuals", "个体样本库"],
        ["list/observation?mine=true", "个人观察"],
        ["list/favorite?mine=true", "我的收藏"],
        ["list/sample?mine=true", "我的样本"],
        ["list/session?mine=true", "问答会话"],
        ["community?scope=mine", "我的帖子"],
        ["community?scope=saved", "收藏的帖子"],
        ["list/question?mine=true", "我的专家问题"],
        ["list/notice", "站内通知"],
        ["profile", "个人资料"],
        ["new/expertApplication", "申请专家认证"],
        ["list/expertApplication?mine=true", "我的认证申请"],
      ],
    ],
  ];
  if (U.role("EXPERT", "SUPER"))
    groups.push([
      "专家工作台",
      [
        ["list/review", "鉴定复核"],
        ["list/question", "问题受理"],
        ["list/suggestion", "知识修订"],
      ],
    ]);
  if (U.role("MANAGER", "WORKER", "SUPER"))
    groups.push([
      "野外协作",
      [
        ["fieldmap", "作业地图与定位"],
        ["fieldkit", "离线采集与轨迹"],
        ["list/task", "调查任务"],
        ["list/project", "调查项目"],
        ["list/area", "作业区"],
        ["list/zone", "作业分区"],
        ["list/flight", "巡查架次"],
        ["export", "成果统计与导出"],
        ["list/observation", "现场观察"],
        ["list/sample", "样本中心"],
        ...(U.role("MANAGER", "SUPER")
          ? [
              ["overview", "调查统计"],
              ["list/account", "成员管理"],
            ]
          : []),
      ],
    ]);
  if (U.role("ADMIN", "SUPER"))
    groups.push([
      "系统管理",
      [
        ["list/account", "账号与权限"],
        ["list/unit", "单位管理"],
        ["list/taxon", "分类维护"],
        ["atlas", "物种资料"],
        ["list/relation", "知识关系"],
        ["list/article", "科普与公告"],
        ["list/post?state=待审核", "帖子审核"],
        ["list/comment", "评论管理"],
        ["list/report", "举报处理"],
        ["list/expertApplication", "专家认证"],
        ["list/question?state=待分配", "专家分派"],
        ["list/review", "观察复核分派"],
        ["list/suggestion", "修订审核"],
        ["list/setting", "接口配置"],
      ],
    ]);
  return groups;
}

const front = [
  ["home", "首页"],
  ["identify/image", "识图"],
  ["identify/audio", "知音"],
  ["atlas", "知识图鉴"],
  ["chat", "知道问答"],
  ["community", "社区交流"],
  ["list/question", "专家问答"],
  ["fieldmap", "野外作业"],
];
const publicKinds = new Set([
  "post",
  "question",
  "sample",
  "article",
  "relation",
  "species",
  "reference",
  "observation",
]);
export function scopedLink(path) {
  return path + (path.includes("?") ? "&" : "?") + "space=work";
}
function areaOf(path, q, kind, publicView) {
  if (
    [
      "home",
      "login",
      "register",
      "reset",
      "chat",
      "community",
      "new/post",
    ].includes(path) ||
    path.startsWith("thread/") ||
    (kind === "post" && (q.space !== "work" || !U.role("ADMIN", "SUPER"))) ||
    (path === "list/post" && (q.mine || (q.space !== "work" && !q.state))) ||
    path.startsWith("identify/")
  )
    return "public";
  if (path === "atlas" || kind === "species") return atlasManagement(q) ? "work" : "atlas";
  const subject = kind || (path.startsWith("list/") ? path.slice(5) : "");
  if ((q.space === "portal" || (q.publicOnly === "true" && q.space !== "work")) &&
      (publicKinds.has(subject) || ["identify", "observation"].includes(subject))) return "public";
  if (q.space === "work" && U.who.id) return "work";
  if (path === "fieldmap" || !U.who.id) return "public";
  if (path.startsWith("item/") && publicView === false) return "work";
  if (
    path.startsWith("list/") &&
    !q.mine &&
    publicKinds.has(path.split("/")[1])
  )
    return "public";
  if (path.startsWith("item/") && (!kind || publicKinds.has(kind)))
    return "public";
  return "work";
}
function navEntry(path, label, active, work = false) {
  const href = "#" + (work ? scopedLink(path) : path);
  return (
    '<a href="' +
    U.html(href) +
    '"' +
    (active ? ' class="active" aria-current="page"' : "") +
    ">" +
    U.html(label) +
    "</a>"
  );
}
/** 登录后回到当前页面；登录、注册、找回密码页本身不带 next。 */
function loginNext(path) {
  return ["home", "login", "register", "reset"].includes(path)
    ? {}
    : { next: location.hash.slice(1) };
}
function renderNavigation(path, title, kind, publicView) {
  const q = U.route().q,
    me = U.who,
    layout = areaOf(path, q, kind, publicView);
  const communityView =
    layout === "public" &&
    (path === "list/post" ||
      path === "new/post" ||
      path.startsWith("thread/") ||
      kind === "post");
  const selected = communityView
    ? "community"
    : kind === "species"
      ? "atlas"
      : kind
        ? "list/" + kind
        : path;
  const frame = document.querySelector("#pageframe");
  frame.dataset.layout = layout;
  if (layout === "work" || path.startsWith("identify/") || path === "chat")
    frame.dataset.service = path.split("/")[0];
  const brand =
    '<a class="portal-brand" href="#home" aria-label="森知平台首页"><span class="mark">' +
    U.icon("leaf") +
    "</span><span><strong>森知</strong><small>野生动植物识别与知识服务平台</small></span></a>";
  const user = me.id
    ? '<a href="#workspace" class="desklink">' +
      U.icon("grid") +
      '工作台</a><a href="#list/notice" class="icon-link notice-bell" data-notice-bell aria-label="站内通知" title="站内通知">' +
      U.icon("bell") +
      '<span class="unread-badge" data-unread aria-hidden="true" hidden></span></a><a href="#profile" class="account-link" title="个人资料"><span class="avatar" aria-hidden="true">' +
      U.html(String(me.name || me.login || "").slice(0, 1)) +
      '</span><span class="account-name">' +
      U.html(me.name) +
      '</span><span class="identity-role">' +
      U.html(U.roles[me.role]) +
      '</span></a><button type="button" class="header-exit">退出</button>'
    : U.ref(U.url("login", loginNext(path)), "登录", "btn") +
      U.ref("#register", "注册", "primary");
  const nav =
    layout === "work"
      ? ""
      : '<nav class="globalnav" aria-label="平台导航"><div>' +
        front.map(([p, l]) => navEntry(p, l, selected === p)).join("") +
        "</div></nav>";
  document.querySelector("#mast").innerHTML =
    '<div class="mast-inner">' +
    brand +
    nav +
    '<div class="account">' +
    user +
    "</div></div>";
  refreshNoticeBadge();
  const exit = frame.querySelector(".header-exit");
  if (exit) exit.onclick = () => U.safe(U.signOut);
  let groups =
    layout === "work"
      ? [
          [
            "工作台",
            [
              ...(U.role("SUPER", "MANAGER") ? [["overview", "数据概览"]] : []),
              ...(U.role("SUPER", "ADMIN") ? [["audit", "统计与日志"]] : []),
              ["workspace", "全部业务"],
            ],
          ],
          ...workspaceGroups(),
        ]
      : [
          [
            "知识服务",
            [
              ["atlas", "物种与分类"],
              ["list/sample", "样本中心"],
              ["list/article", "科普与指南"],
              ["chat", "知道问答"],
            ],
          ],
        ];
  if (layout === "work" && U.role("SUPER"))
    groups = [
      [
        "超级管理员工作台",
        [
          ["overview", "工作台概览"],
          ["list/account", "账号与单位"],
          ["atlas", "物种与知识"],
          ["list/review", "专家协作"],
          ["list/task", "调查任务"],
          ["list/post?state=待审核", "帖子审核"],
          ["list/comment", "评论管理"],
          ["audit", "统计与日志"],
          ["workspace", "全部业务"],
        ],
      ],
    ];
  const rail = document.querySelector("#rail");
  rail.hidden = layout === "public";
  rail.innerHTML =
    layout === "public"
      ? ""
      : '<nav aria-label="' +
        (layout === "work" ? "工作台导航" : "知识功能树") +
        '">' +
        groups
          .map(
            ([label, links]) =>
              '<div class="railgroup"><b>' +
              U.html(label) +
              "</b>" +
              links
                .map(([p, l]) => {
                  const [part, query] = p.split("?");
                  const params = new URLSearchParams(query || "");
                  const active =
                    selected === part &&
                    [...params].every(([k, v]) => q[k] === v) &&
                    (params.has("mine") || !q.mine) &&
                    (params.has("state") || !q.state);
                  return navEntry(p, l, active, layout === "work");
                })
                .join("") +
              "</div>",
          )
          .join("") +
        '<div class="railgroup">' +
        navEntry("home", "返回平台首页", false) +
        "</div></nav>";
  const mobile = document.querySelector("#mobilelinks");
  mobile.innerHTML = [
    ["home", "home", "首页"],
    ["atlas", "book", "图鉴"],
    ["fieldmap", "map", "野外"],
    ["workspace", "user", "我的"],
  ]
    .map(
      ([p, i, l]) =>
        '<a href="#' +
        p +
        '" class="' +
        (selected === p ? "active" : "") +
        '">' +
        U.icon(i) +
        l +
        "</a>",
    )
    .join("");
}
export function shell(path, title) {
  document.querySelector("#shell").innerHTML =
    '<div id="pageframe"><header id="mast"></header><div class="portalframe"><aside id="rail"></aside><div class="stage"><main tabindex="-1" id="content" class="inside"><div class="loading" role="status">正在读取数据…</div></main></div></div></div><nav id="mobilelinks" class="bottomnav" aria-label="移动导航"></nav>';
  renderNavigation(path, title);
}
export function detailNavigation(row) {
  renderNavigation(U.route().path, row.title, row.kind, row.publicView);
}
document.addEventListener(
  "click",
  (e) => {
    const link = e.target.closest?.('a[href^="#"]');
    if (
      !link ||
      !link.closest("#content") ||
      !U.who.id ||
      document.querySelector("#pageframe")?.dataset.layout !== "work"
    )
      return;
    const dst = link.getAttribute("href").slice(1);
    if (/^(item|list|new|edit)\//.test(dst) && !/[?&]space=/.test(dst))
      link.setAttribute("href", "#" + scopedLink(dst));
  },
  true,
);
