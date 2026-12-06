import { mountOverviewSamples } from "./views/overview-samples.js";
import { birdRecordings } from "./views/bird-recordings.js";
import { catalogNote, specialistResult } from "./views/recognition-result.js";
import { detailNavigation } from "./navigation.js";
import { table } from "./components/record-table.js";
import { clearSelectionNotice } from "./components/record-table.js";
import { publicResources } from "./views/public-resources.js";
import { atlasManagement, canCreate, listAction } from "./views/access.js";
import * as U from "./ui.js";
import { bindSpeciesSearch } from "./views/species-search.js";
import { mapView } from "./maps.js";
const {
  api,
  html: h,
  ref,
  ext,
  nfmt: n,
  item,
  head,
  setRoot,
  go,
  url,
  kv,
  btn,
  toast,
  dialogForm,
  refresh,
  names,
  roles,
  role,
} = U;
const commonCols = [
  ["名称 / 标题", (r) => item(r.id, r.title)],
  ["分类", (r) => h(r.category || "—")],
  ["状态", (r) => U.status(r.state)],
  ["记录人", (r) => h(r.ownerName || "—")],
  ["更新时间", (r) => h(U.date(r.updatedAt))],
];
const statusOpts = {
  task: [
    "草稿",
    "待接收",
    "待开始",
    "进行中",
    "待验收",
    "需补正",
    "已完成",
    "已拒收",
    "已取消",
  ],
  post: ["草稿", "待审核", "已发布", "退回修改", "已下架"],
  question: ["待分配", "待接收", "处理中", "待补充", "已答复", "已关闭"],
  review: ["待分配", "待接收", "处理中", "待补充", "已答复"],
  observation: ["草稿", "已提交", "需补正", "已通过"],
  notice: ["未读", "已读"],
  identify: ["待处理", "处理中", "成功", "失败"],
  expertApplication: ["待审核", "已通过", "退回修改"],
  suggestion: ["待审核", "已通过", "退回修改"],
};
const preference = () => {
  const v = document.cookie
    .split("; ")
    .find((x) => x.startsWith("senzhi_size="));
  return v ? Math.min(50, Math.max(1, Number(v.split("=")[1]) || 10)) : 10;
};
function pageGo(path, q, p, s) {
  document.cookie =
    "senzhi_size=" + s + "; Max-Age=2592000; Path=/; SameSite=Lax";
  go(path, { ...q, page: p, size: s });
}
function filterBox(kind, q, extra = "", showState = true) {
  return (
    '<form class="filters" id="query"><input name="q" placeholder="关键词查询" aria-label="关键词" value="' +
    h(q.q || "") +
    '">' +
    (showState && statusOpts[kind]
      ? '<select name="state" aria-label="状态"><option value="">全部状态</option>' +
        statusOpts[kind]
          .map(
            (s) =>
              "<option " +
              (q.state === s ? "selected" : "") +
              ">" +
              s +
              "</option>",
          )
          .join("") +
        "</select>"
      : "") +
    extra +
    (!["account", "log"].includes(kind)
      ? '<select name="sort" aria-label="排序">' +
        [
          ["", "默认排序"],
          ["name", "名称顺序"],
          ["old", "较早记录"],
          ["updated", "最近更新"],
        ]
          .map(
            ([k, t]) =>
              '<option value="' +
              k +
              '" ' +
              (q.sort === k ? "selected" : "") +
              ">" +
              t +
              "</option>",
          )
          .join("") +
        "</select>"
      : "") +
    '<button class="primary">查询</button><button type="button" data-clear>重置</button></form>'
  );
}
function wireQuery(path, q) {
  const f = document.querySelector("#query");
  U.submit(f, (v) => { clearSelectionNotice(document.querySelector("#content")); go(path, { ...q, ...v, page: 1 }); });
  f.querySelector("[data-clear]").onclick = () => {
    clearSelectionNotice(document.querySelector("#content"));
    const next = { ...q, page: 1 };
    for (const field of f.elements) if (field.name) delete next[field.name];
    go(path, next);
  };
}
function roleAccount(r) {
  return '<span class="tag">' + h(roles[r.role]) + "</span>";
}
export async function showList(kind, q, mark) {
  if (kind === "species") {
    go("atlas", q);
    return;
  }
  const path = "list/" + kind,
    params = { size: preference(), ...q };
  const work = document.querySelector("#pageframe").dataset.layout === "work";
  if (work) params.space = "work";
  else if (["post", "question", "article", "sample", "observation"].includes(kind)) {
    params.publicOnly = true;
    delete params.state;
  }
  let data = await api("list/" + kind + "?" + new URLSearchParams(params));
  if (mark !== U.epoch) return;
  let extra = "",
    cols = commonCols.slice();
  if (["sample", "article", "post"].includes(kind)) {
    const opts =
      kind === "sample"
        ? ["图像", "音频"]
        : kind === "article"
          ? ["科普文章", "问答指南", "林草资料", "公告"]
          : ["观察笔记", "科普分享", "求鉴定"];
    extra =
      '<select name="category"><option value="">全部类型</option>' +
      opts
        .map(
          (s) =>
            "<option " +
            (q.category === s ? "selected" : "") +
            ">" +
            s +
            "</option>",
        )
        .join("") +
      "</select>";
  }
  if (kind === "sample")
    cols = [
      ["样本", (r) => item(r.id, r.title)],
      [
        "物种",
        (r) => (r.speciesId ? item(r.speciesId, r.speciesName) : "待鉴定"),
      ],
      ["介质", (r) => h(r.category)],
      ["作业区", (r) => h(r.areaName || "—")],
    ];
  if (kind === "log") {
    extra =
      '<input aria-label="开始日期" name="since" type="date" value="' +
      h(q.since) +
      '"><input aria-label="截止日期" name="until" type="date" value="' +
      h(q.until) +
      '">';
    cols = [
      ["操作", (r) => h(r.action_name)],
      [
        "对象",
        (r) =>
          h(
            (names[r.object_type] || r.object_type || "") +
              " " +
              (r.object_id || ""),
          ),
      ],
      [
        "执行身份",
        (r) =>
          h((r.actor || "") + " · " + (U.roleIdentity(r))),
      ],
      ["结果", (r) => h(r.next_state || r.note)],
      ["时间", (r) => h(U.date(r.created_at))],
    ];
  }
  if (kind === "account")
    cols = [
      ["姓名", (r) => h(r.name)],
      ["登录账号", (r) => h(r.login)],
      ["身份", roleAccount],
      ["状态", (r) => U.status(r.active ? "有效" : "已停用")],
      ...(data.rows.some(r => r.canAuthorize) ? [
        ["授权", (r) => r.canAuthorize ? '<button data-account="' + r.id + '">调整</button>' : ""],
      ] : []),
    ];
  if (kind === "area")
    cols.splice(1, 0, ["区内任务数", r => ref(url("list/task", { areaId:r.id, space:"work" }), String(r.details.taskCount))]);
  if (kind === "task")
    cols = [
      ["调查任务", (r) => item(r.id, r.title)],
      ["执行方式", (r) => h(r.category)],
      ["作业区", (r) => h(r.areaName)],
      ["执行人", (r) => h(r.assigneeName)],
      ["进度", (r) => U.status(r.state)],
    ];
  if (kind === "session")
    cols = [
      ["会话", (r) => ref(url("chat", { session: r.id }), r.title)],
      ...cols.slice(2),
    ];
  if (kind === "favorite")
    cols = [
      ["物种", (r) => item(r.speciesId, r.title)],
      ["收藏时间", (r) => h(U.date(r.createdAt))],
    ];
  let menu =
    (canCreate(kind) && (kind !== "flight" || q.taskId) &&
      (work || ["post", "sample", "question", "observation"].includes(kind))
      ? '<a class="primary" href="' +
        h(url("new/" + kind, q)) +
        '">' +
        U.icon("plus") +
        (work ? "新增" + h(names[kind]) : ({ question: "向专家提问", sample: "上传样本", observation: "记录观察" }[kind] || "发布分享")) +
        "</a>"
      : "") +
    (kind === "identify" ? ref("#identify/image", "提交识别", "primary") : "") +
    (kind === "session" ? ref("#chat", "发起会话", "primary") : "") +
    (kind === "task" && role("WORKER", "MANAGER", "SUPER")
      ? ref(url("export", q), "成果筛选与导出", "btn")
      : "") +
    (kind === "area" ? '<button id="showmap">名录 / 地图</button>' : "");
  setRoot(
    head(names[kind] || kind, "", menu) +
      '<section class="panel">' +
      filterBox(kind, q, extra, work) +
      '<div id="listing"></div><div id="areamap"></div></section>',
  );
  wireQuery(path, q);
  const host = document.querySelector("#listing");
  const paginate = (p, size) => pageGo(path, q, p, size);
  if (!work && ["article", "question", "observation", "sample", "relation"].includes(kind)) {
    publicResources(host, kind, data, paginate);
    return;
  }
  table(host, kind, data, cols, paginate, refresh, listAction(kind, data, q, work));
  if (kind === "area") {
    const mapHost = document.querySelector("#areamap");
    const show = async () => {
      if (!data.rows.length) { mapHost.textContent = "当前条件下没有作业区"; return; }
      const { areaLayers } = await import("./views/area-layers.js");
      await areaLayers(mapHost, data.rows, +q.mapArea || data.rows[0].id);
    };
    document.querySelector("#showmap").onclick = () => {
      if (mapHost.childElementCount) mapHost.textContent = "";
      else U.safe(show);
    };
    if (q.mapArea) await show();
  }
  document.querySelectorAll("[data-account]").forEach(
    (b) =>
      (b.onclick = () =>
        U.safe(async () => {
          const r = data.rows.find((x) => x.id === +b.dataset.account),
            ch = await U.choices(),
            allowed = role("SUPER")
              ? Object.keys(roles).filter((k) => k !== "GUEST")
              : role("MANAGER")
                ? ["USER", "WORKER"]
                : ["USER", "EXPERT", "WORKER", "MANAGER"];
          const units = role("MANAGER")
            ? ch.units.filter(unit => unit.id === U.who.unitId)
            : ch.units;
          dialogForm(
            "调整 " + r.name + " 的授权",
            [
              ...(r.protectedSuper ? [] : [["role", "角色", "select", allowed.map((k) => [k, roles[k]])]]),
              [
                "unitId",
                "所属单位",
                "select",
                [...(!role("MANAGER") || r.unit_id === U.who.unitId ? [["", "无"]] : []),
                  ...units.map((x) => [x.id, x.title])],
              ],
              ...(!role("MANAGER") && !r.protectedSuper ? [["active", "账号有效", "check"]] : []),
            ],
            async v => {
              await api("account/" + r.id, {
                ...v, expectedRole: r.role, expectedUnit: r.unit_id, expectedActive: r.active,
              });
              if (r.id === U.who.id) U.user(await api("me"));
            },
            { role: r.role, active: r.active, unitId: r.unit_id },
          );
        })),
  );
}
function treeShell(content) {
  return (
    '<div class="atlas"><aside class="taxonomy" id="taxonomy"><div class="sectionhead"><h2>分类目录</h2><button type="button" class="mobileOnly" data-close-tree>关闭</button></div><form class="treeSearch"><input name="q" aria-label="搜索分类名称或学名" placeholder="名称或学名"><button>' +
    U.icon("search") +
    '</button></form><div id="nodes"></div></aside><section style="min-width:0"><button class="mobileOnly" id="opentree">' +
    U.icon("tree") +
    " 分类目录</button>" +
    content +
    "</section></div>"
  );
}
async function tree(selected, scope) {
  const box = document.querySelector("#taxonomy");
  if (!box) return;
  const nodes = box.querySelector("#nodes");
  let stored = [];
  try {
    stored = JSON.parse(sessionStorage.getItem("senzhi-tree") || "[]");
  } catch (e) {}
  const open = new Set(stored.slice(-95));
  const path = selected ? await api("directory/" + selected + "/path") : [];
  path.slice(0, -1).forEach((n) => open.add(n.id));
  box.querySelector("[data-close-tree]").onclick = () =>
    box.classList.remove("open");
  document.querySelector("#opentree").onclick = () => {
    box.classList.add("open");
    restoreScroll();
  };
  const save = () =>
    sessionStorage.setItem(
      "senzhi-tree",
      JSON.stringify(Array.from(open).slice(-95)),
    );
  let pages = {},
    scroll = 0;
  try {
    pages =
      history.state?.atlasPages ||
      JSON.parse(sessionStorage.getItem("senzhi-tree-pages") || "{}");
    scroll =
      history.state?.atlasScroll ??
      (Number(sessionStorage.getItem("senzhi-tree-scroll")) || 0);
  } catch {}
  box.addEventListener(
    "scroll",
    () => sessionStorage.setItem("senzhi-tree-scroll", String(box.scrollTop)),
    { passive: true },
  );
  const rememberLeaf = (id) => {
    if (location.hash.split("?")[0] !== "#atlas") return;
    history.replaceState(
      {
        ...history.state,
        atlasPick: id,
        atlasPages: { ...pages },
        atlasScroll: box.scrollTop,
      },
      "",
    );
  };
  document.querySelector("#specieslist")?.addEventListener("click", (e) => {
    const a = e.target.closest("a[href^='#item/']");
    if (a) rememberLeaf(Number(a.hash.split("/")[1].split("?")[0]));
  });
  async function load(parent, container, requested, query = "") {
    const intended =
      requested == null && !query
        ? path.find((v) => (v.parent || null) === (parent || null))
        : null;
    const key = String(parent || 0);
    const response = await api(
      "directory?" +
        new URLSearchParams({
          ...(parent ? { parent } : {}),
          page: requested ?? pages[key] ?? 1,
          size: 40,
          ...(intended ? { focus: intended.id } : {}),
          ...(query ? { q: query } : {}),
        }),
    );
    if (!container.isConnected) return;
    const p = response.page;
    if (!query) {
      pages[key] = p;
      sessionStorage.setItem("senzhi-tree-pages", JSON.stringify(pages));
    }
    container.textContent = "";
    for (const x of response.rows) {
      const group = document.createElement("div"),
        row = document.createElement("div");
      row.className = "treeRow" + (selected === x.id ? " selected" : "");
      const kids = document.createElement("div");
      kids.className = "treeKids";
      group.append(row, kids);
      container.append(group);
      const isSpecies = x.rank === "种";
      const toggle = btn(
        isSpecies ? "·" : open.has(x.id) ? "−" : "+",
        async () => {
          if (isSpecies) {
            rememberLeaf(x.id);
            return go("item/" + x.id, scope);
          }
          if (open.has(x.id)) {
            open.delete(x.id);
            kids.innerHTML = "";
            toggle.textContent = "+";
            toggle.setAttribute("aria-expanded", "false");
          } else {
            open.add(x.id);
            toggle.textContent = "−";
            toggle.setAttribute("aria-expanded", "true");
            await load(x.id, kids);
          }
          save();
        },
      );
      toggle.setAttribute(
        "aria-label",
        (isSpecies ? "查看物种 " : "展开或折叠 ") + x.label,
      );
      if (!isSpecies)
        toggle.setAttribute("aria-expanded", String(open.has(x.id)));
      if (selected === x.id) row.setAttribute("aria-current", "true");
      row.append(toggle);
      const label = btn(
        (x.label === x.latin ? "学名 " : "") + x.label + (isSpecies ? "" : " · " + n(x.amount)),
        () => {
          save();
          if (isSpecies) rememberLeaf(x.id);
          go(
            isSpecies ? "item/" + x.id : "atlas",
            isSpecies ? scope : { ...scope, taxonId: x.id },
          );
        },
        "nodeName",
      );
      label.title = x.rank + " · " + x.latin;
      row.append(label);
      if (!isSpecies && open.has(x.id) && !query) await load(x.id, kids);
    }
    if (response.total === 0)
      container.innerHTML = "<small>没有下级节点或匹配名称</small>";
    if (response.total > response.size) {
      const pg = document.createElement("div");
      pg.className = "maptools";
      if (p > 1)
        pg.append(btn("上页", () => load(parent, container, p - 1, query)));
      pg.append(
        document.createTextNode(
          p + "/" + Math.ceil(response.total / response.size),
        ),
      );
      if (p * response.size < response.total)
        pg.append(btn("下页", () => load(parent, container, p + 1, query)));
      container.append(pg);
    }
  }
  U.submit(box.querySelector("form"), (v) => load(null, nodes, 1, v.q));
  await load(null, nodes);
  restoreScroll();
  function restoreScroll() {
    box.scrollTop = scroll;
    const current = nodes.querySelector('[aria-current="true"]');
    if (current) {
      const b = box.getBoundingClientRect(),
        r = current.getBoundingClientRect();
      if (r.top < b.top || r.bottom > b.bottom)
        box.scrollTop += r.top - b.top - box.clientHeight / 2;
    }
  }
}
export async function showAtlas(q, mark) {
  const data = await api(
      "list/species?" + new URLSearchParams({ size: preference(), ...q }),
    ),
    path = q.taxonId
      ? await api("directory/" + Number(q.taxonId) + "/path")
      : [];
  if (mark !== U.epoch) return;
  const manage = atlasManagement(q);
  const scope = manage ? { space: "work" } : {};
  const filter =
    '<select name="category"><option value="">动植物全部</option>' +
    ["动物", "植物"]
      .map(
        (g) =>
          "<option " +
          (q.category === g ? "selected" : "") +
          ">" +
          g +
          "</option>",
      )
      .join("") +
    '</select><select name="coverage" aria-label="本地资料">' +
    [
      ["", "全部资料"],
      ["full", "四项齐全"],
      ["intro", "有中文介绍"],
      ["habitat", "有生境"],
      ["morphology", "有形态特征"],
      ["photo", "有本地照片"],
      ["audio", "有野外鸟声"],
      ["pending", "四项待补录"],
    ]
      .map(
        ([v, l]) =>
          '<option value="' +
          v +
          '" ' +
          (q.coverage === v ? "selected" : "") +
          ">" +
          l +
          "</option>",
      )
      .join("") +
    "</select>";
  setRoot(
    treeShell(
      head(
        manage ? "物种资料管理" : "物种图鉴",
        path.map((x) => x.label).join(" / "),
        '<a class="btn" href="/api/catalog.zip" title="物种名录、分类与关联资料（ZIP）">' +
          U.icon("download") +
          "下载数据</a>" +
          (q.coverage === "audio" ? '<a class="btn" href="/api/bird-audio/coverage.csv">鸟声覆盖清单</a>' : "") +
          (manage
            ? '<a class="primary" href="#new/species?space=work">' +
              U.icon("plus") +
              "新增物种</a>"
            : ""),
      ) +
        '<div class="panel">' +
        filterBox("species", q, filter) +
        '<div id="specieslist"></div></div>',
    ),
  );
  wireQuery("atlas", q);
  table(
    document.querySelector("#specieslist"),
    "species",
    data,
    [
      [
        "中文名 / 学名",
        (r) =>
          ref(url("item/" + r.id, scope), r.title) +
          '<br><em class="latin">' +
          h(r.details.latin) +
          "</em>",
      ],
      ["类别", (r) => h(r.category)],
      [
        "本地资料",
        (r) => {
          const fields = [
            [r.details.hasIntro, "介绍"],
            [r.details.hasHabitat, "生境"],
            [r.details.hasMorphology, "形态"],
            [r.assetId, "照片"],
            [r.details.hasAudio, "鸟声"],
          ]
            .filter(([v]) => v)
            .map(([, label]) => label);
          return ref(
            url("item/" + r.id, scope),
            fields.length ? fields.join(" · ") : "查看名录",
          );
        },
      ],
    ],
    (p, s) => pageGo("atlas", q, p, s),
    refresh,
    manage ? { can: () => true } : null,
  );
  await tree(history.state?.atlasPick || +q.taxonId || null, scope);
}
const listLink = (k, q, label) =>
  ref(url("list/" + k, q), label || names[k], "btn");
function textblock(k, v) {
  return v
    ? '<section class="section"><h2>' +
        h(k) +
        "</h2><p>" +
        h(v) +
        "</p></section>"
    : "";
}
function profileField(title, field, editorial, profiles) {
  const used = new Set();
  const sources = [];
  if (editorial) sources.push({ value: editorial, name: "森知图鉴" });
  for (const row of profiles) {
    const value = row[field];
    if (!value || used.has(value.trim())) continue;
    used.add(value.trim());
    sources.push({ ...row, value });
  }
  const note = (row) => {
    const bib = row.bibliography?.length
      ? '<details class="bibliography"><summary>原始参考文献（' +
        row.bibliography.length +
        "）</summary><ul>" +
        row.bibliography.map((x) => "<li>" + h(x) + "</li>").join("") +
        "</ul></details>"
      : "";
    return (
      "<p>" +
      h(row.value) +
      '</p><div class="factsource">' +
      (row.url ? ext(row.url, row.name || "来源条目") : h(row.name)) +
      (row.url
        ? "<small>" +
          [
            sourceType(row.url),
            row.attribution,
            row.license,
            row.simplified_display && "本条资料经简体转写",
            row.basis,
            row.matched_name && "来源学名 " + row.matched_name,
          ]
            .filter(Boolean)
            .map(h)
            .join(" · ") +
          "</small>"
        : "") +
      "</div>" +
      bib
    );
  };
  let body = sources.length
    ? note(sources[0])
    : '<p class="muted">暂无可核实的' + h(title) + "资料。</p>";
  if (sources.length > 1)
    body +=
      '<details class="morefacts"><summary>其他资料来源（' +
      (sources.length - 1) +
      "）</summary>" +
      sources.slice(1).map(note).join("") +
      "</details>";
  return (
    '<section class="section speciesFact" data-field="' +
    field +
    '"><h2>' +
    h(title) +
    "</h2>" +
    body +
    "</section>"
  );
}
function sourceType(link) {
  let host;
  try {
    host = new URL(link).hostname.toLowerCase();
  } catch {
    return "来源待核对";
  }
  const domain = (s) => host === s || host.endsWith("." + s);
  if (
    domain("kew.org") ||
    domain("nparks.gov.sg") ||
    domain("si.edu") ||
    domain("fishbase.se")
  )
    return "机构物种资料";
  if (
    domain("gbif.org") ||
    domain("catalogueoflife.org") ||
    domain("sp2000.org.cn")
  )
    return "分类名录";
  if (domain("inaturalist.org")) return "社区观察 · 可查鉴定记录";
  if (domain("wikipedia.org") || domain("wikispecies.org"))
    return "协作百科 · 建议交叉核对";
  return "具名资料 · 查看原文";
}
function seasonalAndVersions(e) {
  if (!e) return "";
  const total = Array(12).fill(0),
    notes = Array.from({ length: 12 }, () => []);
  for (const r of e.months) {
    total[r.m - 1] += Number(r.n);
    notes[r.m - 1].push(r.phase + " " + r.n);
  }
  const names = {
    title: "中文名",
    latin: "学名",
    body: "简介",
    habitat: "生境",
    traits: "形态",
    expertNote: "专家注记",
    source: "出处",
    rank: "等级",
  };
  return (
    '<details class="evidence"><summary>物候记录 · ' +
    total.reduce((a, b) => a + b, 0) +
    " 条</summary>" +
    (total.some(Boolean)
      ? '<p>按观察月份统计。不同地点和年份共用月份，柱高表示记录数。</p><div class="months">' +
        total
          .map(
            (n, i) =>
              '<div title="' +
              h(notes[i].join(" / ")) +
              '"><span>' +
              n +
              '</span><i style="height:' +
              Math.round((52 * n) / Math.max(...total)) +
              'px"></i><small>' +
              (i + 1) +
              "月</small></div>",
          )
          .join("") +
        "</div>" +
        e.sources
          .map(
            (r) =>
              '<div class="line">' +
              U.ext(
                r.source,
                String(r.observed).slice(0, 10) + " · " + r.phase,
              ) +
              " · " +
              h(r.observer) +
              " · " +
              h(r.license) +
              "</div>",
          )
          .join("")
      : "<p>暂无附日期及物候阶段的公开记录。</p>") +
    '</details><details class="evidence"><summary>知识版本对比 · ' +
    e.revisions.length +
    " 次</summary>" +
    (e.revisions
      .map(
        (r) =>
          "<section><b>" +
          h(r.actor) +
          " · " +
          h(U.date(r.time)) +
          "</b>" +
          r.changes
            .map(
              (c) =>
                "<p>" +
                h(names[c.field] || c.field) +
                "<br><del>" +
                h(c.before || "原为空") +
                "</del><br><ins>" +
                h(c.after || "已清空") +
                "</ins></p>",
            )
            .join("") +
          "</section>",
      )
      .join("") || "<p>当前为首次收录版本。</p>") +
    "</details>"
  );
}
async function speciesDetail(d, q, mark) {
  const manage = atlasManagement(q);
  const scope = manage ? { space: "work" } : {};
  const r = d.row,
    x = r.details,
    filter = { speciesId: r.id },
    [samples, obs, refs] = await Promise.all([
      api("list/sample?" + new URLSearchParams({ ...filter, size: 6, publicOnly: !manage })),
      api(
        "list/observation?" +
          new URLSearchParams({ ...filter, publicOnly: true, size: 6 }),
      ),
      api(
        "species/" +
          r.id +
          "/references?" +
          new URLSearchParams({
            page: q.page || 1,
            size: q.size || 8,
            q: q.q || "",
          }),
      ),
    ]);
  if (mark !== U.epoch) return;
  const rel = (d.links[0] && d.links[0].related) || [],
    profiles = d.profiles || [];
  setRoot(
    treeShell(
      '<article class="detail"><div class="crumb">' +
        d.path
          .map((a) =>
            ref(
              a.rank === "种"
                ? url("item/" + a.id, scope)
                : url("atlas", { ...scope, taxonId: a.id }),
              a.label,
            ),
          )
          .join(" / ") +
        '</div><div class="profilebox"><div><div class="tagrow"><span class="tag">' +
        h(r.category) +
        "</span></div><h1>" +
        h(r.title) +
        '</h1><em class="latin">' +
        h(x.latin) +
        "</em><p>" +
        h(x.authority || "") +
        "</p></div>" +
        (r.assetId
          ? '<figure class="speciesCover"><a href="/api/file/' +
            r.assetId +
            '" target="_blank" rel="noopener"><img src="/api/file/' +
            r.assetId +
            '" alt="' +
            h(r.title) +
            '的图鉴照片"></a><figcaption>' +
            (d.cover?.url
              ? ext(d.cover.url, d.cover.credit || "照片出处")
              : h(d.cover?.credit || "本地照片")) +
            "</figcaption></figure>"
          : "") +
        '</div><div class="actions" id="speciesactions"></div>' +
        birdRecordings(d.birdRecordings, r.title) +
        seasonalAndVersions(d.evidence) +
        profileField("物种介绍", "summary", r.body, profiles) +
        profileField("生境", "habitat", x.habitat, profiles) +
        profileField("形态特征", "morphology", x.traits, profiles) +
        ((d.vouchers || []).length
          ? '<section class="section"><h2>馆藏与分类记录</h2>' +
            d.vouchers
              .map(
                (v) =>
                  "<p>" +
                  h(v.summary) +
                  "</p><small>" +
                  ext(v.url, v.name) +
                  " · " +
                  h(sourceType(v.url)) +
                  " · " +
                  h(v.attribution) +
                  "</small>",
              )
              .join("") +
            "</section>"
          : "") +
        kv([
          ["专家补充", h(x.expertNote)],
          ["收录依据", ext(x.source, "名称与分类来源")],
          ...(d.path || [])
            .filter((a) => a.taxon_url)
            .map((a) => [
              "属级分类依据",
              ext(a.taxon_url, a.latin + " · 分类原始记录"),
            ]),
          ...(d.path || [])
            .filter((a) => a.label_source)
            .map((a) => ["分类中文名", ext(a.label_source, a.label + " · " + a.latin)]),
          ...profiles
            .filter((v) => v.vernacular)
            .map((v) => [
              "来源中文名",
              h(v.vernacular) + " · " + ext(v.url, v.name),
            ]),
          ["名录编号", h(d.taxonomy.external_key)],
          ["异名", h(d.taxonomy.aliases || "未收录")],
        ]) +
        '<section class="section"><h2>样本与观察</h2>' +
        (!samples.total
          ? '<p class="muted">该物种暂无可公开查看的图像或音频样本。</p>'
          : "") +
        '<div class="actions">' +
        listLink(
          "sample",
          { ...filter, category: "图像" },
          "图像 " + d.imageCount,
        ) +
        listLink(
          "sample",
          { ...filter, category: "音频" },
          "音频 " + d.audioCount,
        ) +
        listLink(
          "observation",
          { ...filter, publicOnly: true },
          "公开观察 " + obs.total,
        ) +
        '</div><div class="samplegrid">' +
        samples.rows
          .map(
            (m) =>
              '<a href="#item/' +
              m.id +
              '">' +
              (m.category === "图像"
                ? '<img src="/api/file/' +
                  m.assetId +
                  '" alt="' +
                  h(m.title) +
                  '">'
                : U.icon("sound")) +
              h(m.title) +
              "</a>",
          )
          .join("") +
        "</div></section>" +
        '<section class="section"><h2>知识关系图</h2><div id="species-network"></div></section></article>' +
        '<section class="panel"><h2>关联资料</h2><form id="refq" class="filters"><input name="q" value="' +
        h(q.q || "") +
        '" placeholder="检索本物种资料"><button>查询</button></form><div id="refs"></div></section>',
    ),
  );
  (await import("./species-network.js")).speciesNetwork(
    document.querySelector("#species-network"),
    d,
    rel,
    obs.total,
  );
  if (mark !== U.epoch) return;
  let a = document.querySelector("#speciesactions");
  a.append(
    btn(d.favorite.length ? "取消收藏" : "收藏物种", async () => {
      if (!U.who.id) return U.login();
      if (d.favorite.length)
        return U.removeRows("favorite", d.favorite, refresh, "取消收藏");
      await api("create/favorite", { parentId: r.id });
      refresh();
    }),
  );
  a.insertAdjacentHTML(
    "beforeend",
    ref("#identify/image", "识图", "btn") +
      ref(
        url("chat", { question: r.title + "的特征是什么？" }),
        "智能问答",
        "btn",
      ) +
      ref(
        url("new/question", { title: "请教" + r.title + "的特征" }),
        "专家求证",
        "btn",
      ) +
      (role("EXPERT", "SUPER")
        ? ref(url("new/suggestion", { speciesId: r.id }), "提出修订", "btn")
        : "") +
      (manage ? ref(url("edit/" + r.id, scope), "编辑档案", "btn") : ""),
  );
  table(
    document.querySelector("#refs"),
    "reference",
    refs,
    [
      [
        "资料 / 出处",
        (t) =>
          ext(t.url, t.name) +
          "<br><small>" +
          h(sourceType(t.url)) +
          " · " +
          h(t.attribution) +
          "</small>",
      ],
      ["类型", (t) => h(t.resource_type)],
      [
        "资料内容",
        (t) =>
          "<details><summary>查看摘录</summary>" +
          [t.summary, t.habitat, t.morphology]
            .filter(Boolean)
            .map(h)
            .join("<br>") +
          "<br><small>" +
          h(t.license) +
          "</small></details>",
      ],
    ],
    (p, s) => pageGo("item/" + r.id, q, p, s),
    refresh,
    manage ? { can: () => true } : null,
  );
  U.submit(document.querySelector("#refq"), (v) => { clearSelectionNotice(document.querySelector("#refs")); go("item/" + r.id, { ...q, ...v, page: 1 }); });
  await tree(r.id, scope);
}
function actionButton(target, r, cmd, label, defs = [], defaults = {}) {
  target.append(
    btn(label, async () => {
      if (defs.length) {
        const leavesQueue = cmd === "reject" && role("EXPERT") && ["question", "review"].includes(r.kind);
        dialogForm(
          label,
          defs,
          async (v) => {
            await api("action/" + r.id + "/" + cmd, v);
            toast("已" + label);
          },
          defaults,
          leavesQueue ? () => U.replaceRoute("list/" + r.kind, { assigned: true, space: "work" }) : refresh,
        );
        return;
      }
      await api("action/" + r.id + "/" + cmd, {});
      toast("操作已保存");
      refresh();
    }),
  );
}
const reason = [["reason", "意见或原因", "textarea", [], true]];

async function openReview(row, detail) {
  const counting = !!detail.countReview;
  const species = counting ? [] : (await U.choices()).featured;
  const options = [["", "请选择物种"], ...species.map(s => [s.id, s.title + " · #" + s.id])];
  if (row.speciesId && !options.some(([id]) => id === row.speciesId))
    options.push([row.speciesId, (row.speciesName || "图鉴物种") + " · #" + row.speciesId]);
  const target = counting ? "reviewedCount" : "speciesId";
  const form = dialogForm("提交专业答复", [
    ...reason, ["verdict", "结论", "select", ["确认", "暂不能确定"]],
    counting ? [target, "专家核定数量", "number"] : [target, "确认物种", "select", options],
  ], v => api("action/" + row.id + "/answer", v), { speciesId: row.speciesId });
  const field = form.elements[target];
  if (counting) {
    field.min = "0";
    field.max = "100000";
    field.step = "1";
    const caption = document.createElement("small");
    caption.textContent = "机器计数 " + detail.countReview.count + " 个" +
      (detail.countReview.correctedCount == null ? "" : " · 人工校正 " + detail.countReview.correctedCount + " 个");
    field.parentElement.append(caption);
  } else {
    bindSpeciesSearch(field);
  }
  const change = () => {
    const confirmed = form.elements.verdict.value === "确认";
    field.parentElement.hidden = !confirmed;
    field.disabled = !confirmed;
    field.required = confirmed;
  };
  form.elements.verdict.onchange = change;
  change();
}
async function actions(r, d, holder) {
  const work = document.querySelector("#pageframe").dataset.layout === "work";
  const own = U.who.id === r.ownerId || (work && role("SUPER")),
    manager = work && (role("SUPER") || (role("MANAGER") && U.who.unitId === r.unitId)),
    expert = work && (role("SUPER") || (role("EXPERT") && U.who.id === r.assigneeId)),
    worker = work && (role("SUPER") || (role("WORKER") && U.who.id === r.assigneeId));
  const link = (k, q, l) =>
    holder.insertAdjacentHTML("beforeend", ref(url(k, q), l, "btn"));
  const ab = (cmd, label, defs = [], defaults = {}) =>
    actionButton(holder, r, cmd, label, defs, defaults);
  if (r.kind === "relation")
    link("list/relation", { q: r.title }, "查看关联物种");
  if (r.kind === "sample")
    link("identify/" + (r.category === "音频" ? "audio" : "image"),
      { assetId: r.assetId }, "用此样本识别");
  if (!U.who.id) return;
  if (r.kind === "identify") {
    link(
      "identify/" + (r.category === "声音辨识" ? "audio" : "image"),
      { assetId: r.assetId, category: r.category },
      "重新识别",
    );
    if (r.state === "成功")
      link(
        "new/observation",
        { identifyId: r.id, title: r.category + "观察" },
        "保存为观察",
      );
  }
  if (r.kind === "observation") {
    if (d.canReturnObservation) ab("return", "退回这条观察", reason);
    if (own && ["草稿", "需补正"].includes(r.state))
      link("edit/" + r.id, {}, "编辑观察");
    if (own && r.state !== "草稿") {
      const ch = await U.choices();
      holder.append(
        btn("申请专家复核", () =>
          dialogForm(
            "申请专家复核",
            [
              [
                "assigneeId",
                "受理专家",
                "select",
                [
                  ["", "由管理员分派"],
                  ...ch.experts.map((x) => [x.id, x.name]),
                ],
              ],
              ["body", "观察背景", "textarea"],
            ],
            (v) => api("create/review", { ...v, parentId: r.id }),
          ),
        ),
      );
    }
    if (
      manager &&
      r.taskId &&
      !r.details.verified &&
      !r.details.exceptionApproved
    )
      ab("exception", "批准定位例外", reason);
    if (own || (work && role("ADMIN", "EXPERT", "SUPER")))
      link("list/review", { parentId: r.id, space: "work" }, "查看复核");
  }
  if (r.kind === "sample") {
    if (d.canReadOriginal)
      holder.insertAdjacentHTML(
        "beforeend",
        ref("/api/file/" + r.assetId + "/original", "查看原始文件", "btn"),
      );
    if (work && d.canDelete) link("edit/" + r.id, {}, "修改物种关联");

  }
  if (r.kind === "post") {
    if (own && ["已发布", "退回修改", "草稿"].includes(r.state))
      link("edit/" + r.id, {}, "编辑分享");
    if (r.state === "已发布") {
      holder.append(
        btn(
          d.liked && d.liked.length ? "取消点赞" : "点赞 " + d.likes,
          async () => {
            if (d.liked.length) await api("action/" + r.id + "/unlike", {});
            else await api("create/like", { parentId: r.id });
            refresh();
          },
        ),
      );
      for (const [k, label] of [
        ["comment", "评论"],
        ["report", "举报"],
      ])
        holder.append(
          btn(label, () =>
            dialogForm(label, [["body", "内容", "textarea", [], true]], (v) =>
              api("create/" + k, { ...v, parentId: r.id }),
            ),
          ),
        );
    }
  }
  if (
    role("SUPER", "ADMIN") &&
    ["post", "suggestion", "expertApplication"].includes(r.kind)
  ) {
    if (r.state === "待审核") {
      ab("approve", "审核通过");
      ab("return", "退回修改", reason);
    }
    if (r.kind === "post" && r.state === "已发布") ab("hide", "下架", reason);
  }
  if (r.kind === "report" && role("SUPER", "ADMIN") && r.state === "待处理")
    ab("resolve", "处理举报", reason);
  if (["question", "review"].includes(r.kind)) {
    if (work && r.state === "待分配" && role("ADMIN", "SUPER")) {
      let ch = await U.choices();
      ab("assign", "分派专家", [
        [
          "assigneeId",
          "受理专家",
          "select",
          ch.experts.map((x) => [x.id, x.name]),
          true,
        ],
      ]);
    }
    if (r.state === "待接收" && expert) {
      ab("accept", "接受分派");
      ab("reject", "拒绝接收", reason);
    }
    if (r.state === "处理中" && expert) {
      ab("more", "要求补充材料", reason);
      if (r.kind === "question") ab("answer", "提交专业答复", reason);
      else holder.append(btn("提交专业答复", () => openReview(r, d)));
    }
    if (r.state === "待补充" && own) {
      holder.append(btn("补充材料", () => supplement(r)));
    }
    if (r.state === "已答复" && own)
      ab(
        "close",
        "确认解决",
        r.kind === "question" ? [["public", "公开这组问答", "check"]] : [],
      );
  }
  if (r.kind === "task") {
    if (manager && ["草稿", "已拒收"].includes(r.state)) {
      link("edit/" + r.id, {}, "编辑计划");
      ab("publish", "发布并分派");
    }
    if (worker && r.state === "待接收") {
      ab("accept", "接收任务");
      ab("reject", "拒收", reason);
    }
    if (worker && r.state === "待开始") ab("start", "开始执行");
    if (worker && ["进行中", "需补正"].includes(r.state)) {
      link(
        "new/" + (r.category === "地面走查" ? "observation" : "flight"),
        { taskId: r.id },
        r.category === "地面走查" ? "现场采集" : "登记架次",
      );
      ab("submit", "提交验收", [["reason", "现场总结", "textarea", [], true]]);
    }
    if (manager && r.state === "待验收") {
      ab("approve", "验收通过");
      ab("return", "退回补正", reason);
    }
    if (manager && ["待接收", "待开始", "已拒收", "需补正"].includes(r.state))
      ab("reopen", "重开新版本", reason);
    if (manager && ["草稿", "待接收", "待开始", "已拒收"].includes(r.state))
      ab("cancel", "取消任务", reason);
    for (const k of ["plan", "point", "observation", "sample", "flight"])
      link("list/" + k, { taskId: r.id }, names[k]);
  }
  if (r.kind === "notice" && r.state === "未读") ab("read", "标为已读");
  if (["area", "zone", "project"].includes(r.kind) && manager) {
    link("edit/" + r.id, {}, "编辑");
    if (["area", "zone"].includes(r.kind))
      ab(
        r.state === "有效" ? "disable" : "enable",
        r.state === "有效" ? "停用区域" : "恢复区域",
        reason,
      );
    if (r.kind === "area") {
      link("new/zone", { areaId: r.id }, "划分作业分区");
      link("list/task", { areaId: r.id }, "区内任务");
      link("new/task", { areaId: r.id }, "新增区内任务");
    }
  }
  if (
    work && ["article", "relation", "unit", "setting", "taxon"].includes(r.kind) &&
    role("ADMIN", "SUPER")
  )
    link("edit/" + r.id, {}, "编辑");
  if (r.kind === "session") link("chat", { session: r.id }, "继续问答");
}
async function supplement(r) {
  const d = U.modal(
    "补充材料",
    "<form>" +
      U.fields([["reason", "补充说明", "textarea", [], true]]) +
      '<label class="field">补充照片或音频<input type="file" accept="image/jpeg,image/png,audio/wav,audio/mpeg"></label><button class="primary">提交</button></form>',
  );
  U.submit(d.querySelector("form"), async (v) => {
    const f = d.querySelector("input[type=file]").files[0];
    if (f) {
      const fd = new FormData();
      fd.append("file", f);
      v.assetId = (await api("upload", fd)).id;
    }
    await api("action/" + r.id + "/supplement", v);
    U.closeModal();
    refresh();
  });
}
export async function showDetail(id, q, mark) {
  const d = await api("item/" + id);
  if (mark !== U.epoch) return;
  const r = d.row,
    x = r.details;
  detailNavigation(r);
  if (r.kind === "post" && (q.space !== "work" || !role("ADMIN", "SUPER"))) {
    const { thread } = await import("./views/community/thread.js");
    return thread(id, q, mark);
  }
  if (r.kind === "species") return speciesDetail(d, q, mark);
  const media = (asset, type) =>
    type === "音频" || r.category === "声音辨识"
      ? '<audio controls src="/api/file/' + Number(asset) + '"></audio>'
      : '<img class="cover-preview" src="/api/file/' +
        Number(asset) +
        '" alt="记录附件">';
  const keys = {
    mode: "调用模式",
    originalAnswer: "转交的智能回答",
    preferredExpert: "意向专家编号",
    source: "来源",
    error: "失败原因",
    finishedAt: "完成时间",
    date: "观察日期",
    habitat: "生境",
    quantity: "数量",
    locationLabel: "公开位置",
    tentative: "暂定物种",
    conclusion: "专家意见",
    verdict: "鉴定结论",
    expert: "处理专家",
    reason: "例外原因",
    distance: "距计划点（米）",
    inside: "位于范围内",
    verified: "自动核验通过",
    exceptionApproved: "例外已批准",
    returnReason: "退回原因",
    exceptionReason: "处理意见",
    planVersion: "计划版本",
    areaVersion: "区域版本",
    start: "开始",
    end: "结束",
    requirements: "材料要求",
    priority: "优先级",
    summary: "现场总结",
    locationSource: "位置来源",
    longitude: "经度",
    latitude: "纬度",
    accuracy: "精度要求（米）",
    individual: "样本库个体编号",
    count: "原始识别目标数",
    reviewedCount: "专家核定数量",
    correctedCount: "人工校正目标数",
    correctedBy: "校正人",
    pointCount: "轨迹点数",
    distanceMeters: "实测长度（米）",
    outsidePoints: "越界点数",
    meanDeviation: "平均偏离样线（米）",
    maxDeviation: "最大偏离样线（米）",
    similarity: "个体相似度",
    model: "推理模型",
    device: "推理设备",
    evidence: "画面依据",
    inferenceMs: "推理用时（毫秒）",
    generatedTokens: "生成词元数",
    trainingCount: "模型标注样本数",
    classes: "模型覆盖物种数",
    phenophase: "物候阶段",
    district: "地区",
    leader: "负责人",
    targets: "重点动植物",
    members: "成员",
    photoCount: "照片数",
    radius: "到达半径（米）",
    photos: "最低照片数",
    authority: "命名人",
  };
  const kvs = Object.entries(keys)
    .filter(([k]) => x[k] !== undefined && x[k] !== null)
    .map(([k, l]) => [
      l,
      k === "source"
        ? ext(x[k], x[k])
        : h(typeof x[k] === "boolean" ? (x[k] ? "是" : "否") : x[k]),
    ]);
  if (x.flightId) kvs.push(["关联架次", item(x.flightId, "查看架次")]);
  if (x.referenceId)
    kvs.push(["原回答来源", item(x.referenceId, "查看引用条目")]);
  if (x.identifyId) kvs.push(["机器识别", item(x.identifyId, "查看原始任务")]);
  if (x.fix)
    kvs.push([
      "原始定位",
      h(
        x.fix.longitude +
          ", " +
          x.fix.latitude +
          " · " +
          x.fix.accuracy +
          " m · " +
          U.date(x.fix.time),
      ),
    ]);
  if (r.speciesId)
    kvs.push(["关联物种", item(r.speciesId, r.speciesName || "物种档案")]);
  if (r.parentId)
    kvs.push(["关联记录", item(r.parentId, "查看 #" + r.parentId)]);
  if (r.taskId) kvs.push(["关联任务", item(r.taskId, "查看任务")]);
  if (r.assigneeId) kvs.push(["受理 / 执行人", h(r.assigneeName)]);
  const children = d.children || [];
  setRoot(
    head(names[r.kind] || r.kind) +
      '<article class="detail"><div class="tagrow">' +
      U.status(r.state) +
      "<small>" +
      h(r.category) +
      " · #" +
      r.id +
      "</small></div><h1>" +
      h(r.title) +
      '</h1><p class="meta">' +
      h(r.ownerName) +
      " · " +
      h(U.date(r.createdAt)) +
      "</p>" +
      textblock("记录说明", r.body) +
      kv(kvs) +
      (r.assetId
        ? '<div class="mediawrap">' +
          media(r.assetId, r.category) +
          (x.correctedBoxes || x.boxes || [])
            .map(
              (b) =>
                '<span class="bbox" style="left:' +
                b[0] * 100 +
                "%;top:" +
                b[1] * 100 +
                "%;width:" +
                b[2] * 100 +
                "%;height:" +
                b[3] * 100 +
                '%"></span>',
            )
            .join("") +
          "</div>"
        : "") +
      (d.fileInfo
        ? '<p class="mediaNote">' +
          h(d.fileInfo.filename) +
          " · " +
          n(d.fileInfo.bytes) +
          " 字节 · " +
          ext(d.fileInfo.source, d.fileInfo.credit) +
          "</p>"
        : "") +
      (d.files || [])
        .filter((a) => a !== r.assetId)
        .map(
          (a) =>
            '<a class="btn" href="/api/file/' +
            a +
            '" target="_blank" rel="noopener">查看附件 #' +
            a +
            "</a>",
        )
        .join("") +
      (x.candidates
        ? "<h2>" +
          (x.mode === "模拟结果" ? "模拟候选结果" : "模型候选结果") +
          "</h2>" +
          x.candidates
            .map(
              (c) =>
                '<div class="line">' +
                (c.id ? item(c.id, c.name) : h(c.name)) +
                "<span>" +
                (x.model
                  ? "模型自评 "
                  : x.mode === "模拟结果"
                    ? "模拟分值 "
                    : "相似度 ") +
                h(c.score) +
                "</span></div>" +
                catalogNote(c),
            )
            .join("")
        : "") +
      specialistResult(x) +
      '<div id="detailsmap"></div><div id="detailactions" class="actions"></div></article>' +
      (d.revisions || []).map(v => {
        const old = v.snapshot, facts = old.details;
        return '<details class="panel"><summary>退回前的观察 · 版本 ' + h(v.version) +
          '</summary><p>' + h(v.reviewer) + ' · ' + h(U.date(v.time)) + ' · ' + h(v.reason) +
          '</p>' + kv([["原观察",h(old.title)],["原说明",h(old.body)],["数量",h(facts.quantity)],
            ["生境",h(facts.habitat)],["原计划版本",h(facts.planVersion)],["原计划点",h(old.pointId)],
            ["附件编号",h(old.files.join("、"))]]) + '</details>';
      }).join("") +
      (children.length
        ? '<section class="panel conversation"><h2>交流记录</h2>' +
          children
            .map(
              (c) =>
                '<div class="bubble"><b>' +
                h(c.ownerName) +
                " · " +
                h(c.title) +
                "</b><p>" +
                h(c.body) +
                "</p>" +
                (c.assetId ? ref("/api/file/" + c.assetId, "打开附件") : "") +
                "<small>" +
                h(U.date(c.createdAt)) +
                "</small></div>",
            )
            .join("") +
          "</section>"
        : "") +
      ((d.history || []).length
        ? '<section class="section panel"><h2>处理历史</h2>' +
          d.history
            .map(
              (v) =>
                '<div class="line"><span>' +
                h(v.name) +
                " · " +
                h(U.roleIdentity(v)) +
                " · " +
                (v.prev_state ? h(v.prev_state) + " → " + h(v.next_state) :
                  v.action_name === "create" ? "创建 · " + h(v.next_state) : v.next_state === "成功" ? "操作已完成" : h(v.next_state)) +
                " " +
                h(v.note) +
                "</span><small>" +
                h(U.date(v.created_at)) +
                "</small></div>",
            )
            .join("") +
          "</section>"
        : ""),
  );
  if (x.boundary || x.longitude != null || r.kind === "track") {
    let p = (d.points || []).map((z) => ({
      xy: [+z.details.longitude, +z.details.latitude],
      label: z.title,
      pick: () => go("item/" + z.id),
    }));
    for (const pos of d.positions || []) {
      const goTo = () => go("item/" + pos.id);
      p.push({
        xy: [pos.longitude, pos.latitude],
        label: pos.title + " · " + pos.source,
        color: "#ae6230",
        pick: goTo,
      });
      if (
        pos.fix &&
        (pos.fix.longitude !== pos.longitude ||
          pos.fix.latitude !== pos.latitude)
      )
        p.push({
          xy: [pos.fix.longitude, pos.fix.latitude],
          label: "设备原始定位",
          color: "#536c9a",
          pick: goTo,
        });
    }
    if (x.longitude != null)
      p.push({ xy: [+x.longitude, +x.latitude], label: r.title });
    if (x.launch) p.push({ xy: x.launch, label: "起降点" });
    mapView(document.querySelector("#detailsmap"), {
      areas: [
        ...(x.areaBoundary
          ? [{ geometry: x.areaBoundary, name: "发布时作业区" }]
          : []),
        ...(x.zoneBoundary
          ? [{ geometry: x.zoneBoundary, name: "发布时分区" }]
          : []),
        ...(x.boundary ? [{ geometry: x.boundary, name: r.title }] : []),
        ...(x.survey ? [{ geometry: x.survey, name: "普查范围" }] : []),
      ],
      points: p,
      route: r.kind === "track" ? x.plannedRoute || [] : x.route || [],
      actual: r.kind === "track" ? x.route || [] : [],
    });
  }
  if (r.kind === "area" && role("MANAGER","WORKER","SUPER")) {
    const { areaLayers } = await import("./views/area-layers.js");
    await areaLayers(document.querySelector("#detailsmap"), [r], r.id);
  }
  await actions(r, d, document.querySelector("#detailactions"));
  if (r.kind === "track")
    document
      .querySelector("#detailsmap")
      .insertAdjacentHTML(
        "beforeend",
        '<p class="meta">棕色虚线为计划样线，蓝色实线为实测或导入轨迹。</p>',
      );
  if (r.kind === "task")
    document
      .querySelector("#detailactions")
      .insertAdjacentHTML(
        "beforeend",
        ref(
          url("fieldkit", { taskId: r.id, space: "work" }),
          "离线采集与轨迹",
          "btn",
        ) +
          ref(
            url("list/track", { taskId: r.id, space: "work" }),
            "计划与实际轨迹",
            "btn",
          ),
      );

  if (r.kind === "individual" && (U.who.id === r.ownerId || role("SUPER")))
    document
      .querySelector("#detailactions")
      .insertAdjacentHTML(
        "beforeend",
        ref("#edit/" + r.id, "编辑个体资料", "btn"),
      );
  if (r.kind === "identify")
    (await import("./recognition.js")).countEditor(
      r,
      document.querySelector("#detailactions"),
    );
}
export async function showFieldResults(q, mark) {
  const filter = { kindFilter: "task", ...q },
    d = await api("field-results?" + new URLSearchParams(filter)),
    ch = await U.choices();
  if (mark !== U.epoch) return;
  const options = (xs) => [
    ["", "全部"],
    ...xs.map((x) => [x.id, x.title || x.name]),
  ];
  const defs = [
    ["areaId", "作业区", "select", options(ch.areas)],
    ["zoneId", "分区", "select", options(ch.zones)],
    ["method", "执行方式", "select", [["", "全部"], "地面走查", "无人机巡查"]],
    ["workerId", "人员", "select", options(ch.workers)],
    ["speciesId", "物种编号", "number"],
    ["since", "从", "date"],
    ["until", "到", "date"],
    [
      "kindFilter",
      "成果类型",
      "select",
      ["task", "point", "observation", "sample", "flight", "track"].map((k) => [
        k,
        names[k],
      ]),
    ],
  ];
  setRoot(
    head(
      "成果统计与导出",
      "按地域、执行方式、日期、作业人员和物种汇总任务成果。",
    ) +
      '<section class="panel"><form id="exportFilters"><div class="formgrid">' +
      U.fields(defs, filter) +
      '</div><div class="actions"><button class="primary">查询成果</button>' +
      ref(
        "/api/export.csv?" + new URLSearchParams(filter),
        "导出当前类型 CSV",
        "btn",
      ) +
      ref(
        "/api/export.csv?" + new URLSearchParams({ ...filter, kindFilter: "" }),
        "导出全部关联类型 CSV",
        "btn",
      ) +
      '</div></form></section><section class="section panel"><h2>' +
      h(names[filter.kindFilter]) +
      " · " +
      n(d.counts[filter.kindFilter]) +
      '</h2><div id="exportRows"></div></section>',
  );
  U.submit(document.querySelector("#exportFilters"), (v) => { clearSelectionNotice(document.querySelector("#exportRows")); go("export", { ...v, page:1 }); });
  table(
    document.querySelector("#exportRows"),
    filter.kindFilter,
    d,
    [
      ["记录", (r) => item(r.id, r.title)],
      ["所属任务", (r) => item(r.tid, r.task)],
      ["方式", (r) => h(r.method)],
      ["执行人", (r) => h(r.worker)],
      ["状态", (r) => h(r.state)],
    ],
    (p, s) => pageGo("export", filter, p, s),
    refresh, { can: row => row.canRemove, verb: "移出" },
  );
}
export async function showOverview(q, mark) {
  let d = await api("overview?" + new URLSearchParams(q)),
    ch = await U.choices();
  if (mark !== U.epoch) return;
  const ops = (rows, v) =>
    '<option value="">全部</option>' +
    rows
      .map(
        (x) =>
          '<option value="' +
          x.id +
          '" ' +
          (+v === x.id ? "selected" : "") +
          ">" +
          h(x.title) +
          "</option>",
      )
      .join("");
  const palette = [
    "#9aa29d",
    "#b99c65",
    "#d2b27a",
    "#2f6fa3",
    "#709797",
    "#a87567",
    "#1f5c45",
    "#b3261e",
    "#c9cfcb",
    "#627383",
  ];
  // 任务阶段固定按完整流程列出，数量为 0 的阶段也显示
  d.states = [
    ...statusOpts.task.map((label) => ({
      label,
      amount: d.states.find((x) => x.label === label)?.amount || 0,
    })),
    ...d.states.filter((x) => !statusOpts.task.includes(x.label)),
  ];
  const t = d.totals,
    progress = d.states.find((x) => x.label === "进行中")?.amount || 0;
  const ringTotal = d.states.reduce((sum, x) => sum + x.amount, 0);
  let cumulative = 0;
  const stops = d.states
    .map((x, i) => {
      const start = cumulative;
      cumulative += (x.amount * 100) / (ringTotal || 1);
      return (
        palette[i % palette.length] + " " + start + "% " + cumulative + "%"
      );
    })
    .join(",");
  const scope = [
    ch.units.find((v) => v.id === +q.unitId)?.title ||
      (U.role("SUPER") ? "全部单位" : "本单位"),
    ch.areas.find((v) => v.id === +q.areaId)?.title || "全部作业区",
    q.groupName || "全部物种",
    [q.since, q.until].filter(Boolean).join(" 至 ") || "全部日期",
  ];
  const groupLabel = d.groups
    .map((x) => h(x.label) + " " + n(x.amount))
    .join(" / ");
  const metric = (label, value, context) =>
    '<div class="metric"><span>' +
    label +
    "</span><b>" +
    value +
    "</b><small>" +
    context +
    "</small></div>";
  setRoot(
    '<div class="overview-desk"><header class="service-title"><div><span class="module-label">' +
      U.icon("grid") +
      h(roles[U.who.role]) +
      '工作台</span><h1>系统数据概览</h1><p class="meta">' +
      scope.map(h).join(" / ") +
      '</p></div><div class="actions">' +
      (role("SUPER") ? ref("#audit", "统计与日志", "btn") : "") +
      '<button type="button" id="show-overview-filters" aria-expanded="false">筛选</button></div></header>' +
      '<section class="overview-filters" hidden><form id="overviewfilter" class="filters"><label>单位<select name="unitId">' +
      ops(ch.units, q.unitId) +
      '</select></label><label>作业区<select name="areaId">' +
      ops(ch.areas, q.areaId) +
      '</select></label><label>物种类别<select name="groupName"><option value="">全部物种</option>' +
      ["动物", "植物"]
        .map(
          (x) =>
            "<option " +
            (q.groupName === x ? "selected" : "") +
            ">" +
            x +
            "</option>",
        )
        .join("") +
      '</select></label><label>从<input type="date" name="since" value="' +
      h(q.since) +
      '"></label><label>至<input name="until" type="date" value="' +
      h(q.until) +
      '"></label><button class="primary">应用筛选</button>' +
      ref("#overview", "重置") +
      "</form></section>" +
      '<div class="overview-metrics">' +
      metric("物种总数", n(t.species), groupLabel || "当前范围无物种") +
      metric(
        "样本总数",
        n(t.sample),
        "图像 " + n(t.images) + " / 音频 " + n(t.sounds),
      ) +
      metric("调查任务", n(t.task), "进行中 " + n(progress)) +
      metric(
        "作业区",
        n(t.areas),
        "分区 " + n(t.zone) + " / 计划点 " + n(t.point),
      ) +
      metric("观察记录", n(t.observation), "已通过 " + n(t.approved)) +
      metric(
        "单位 / 用户",
        n(t.units) + " / " + n(t.users),
        "统计时间 " + h(U.date(d.time)),
      ) +
      "</div>" +
      '<div class="overview-panels"><section class="audit-card"><h2>物种与作业区地理分布</h2><div id="overviewmap"></div><small class="meta">点击作业区筛选统计，点击观察点查看记录。</small></section>' +
      '<section class="audit-card"><h2>作业任务状态</h2><div class="status-ring"><div class="donut" role="img" aria-label="调查任务 ' +
      ringTotal +
      ' 个" style="background:' +
      (stops ? "conic-gradient(" + stops + ")" : "#dde6dc") +
      '"><b>' +
      n(ringTotal) +
      '</b></div><div class="status-legend">' +
      (d.states
        .map(
          (x, i) =>
            "<span" +
            (x.amount ? "" : ' class="zero"') +
            '><i style="background:' +
            palette[i % palette.length] +
            '"></i>' +
            h(x.label) +
            "<b>" +
            n(x.amount) +
            "</b></span>",
        )
        .join("") || "当前范围暂无任务") +
      "</div></div></section>" +
      '<section class="audit-card"><h2>各物种样本量</h2><div class="samplebars"><p class="meta">本页物种 · 深绿为图像，浅绿为音频</p>' +
      '<div id="sample-bars"></div>' +
      "</div></section>" +
      '<section class="audit-card"><h2>样本统计明细</h2><p>' +
      ref(
        url("list/sample", { ...q, unknown: true }),
        "待鉴定样本 " + n(d.unknown),
      ) +
      " · " +
      ref("/api/export.csv?" + new URLSearchParams(q), "导出调查成果 CSV") +
      '</p><div id="statdetail"></div><div id="sample-page-status" class="mini" role="status"></div></section></div>' +
      '<details class="overview-more"><summary>更多业务统计</summary><p>巡查样线 ' +
      n(t.routes) +
      " · 社区分享 " +
      n(t.posts) +
      " · 专家问题 " +
      n(t.questions) +
      " · 待审核、分派或验收 " +
      n(t.pending) +
      "</p></details></div>",
  );
  const toggle = document.querySelector("#show-overview-filters"),
    filterPanel = document.querySelector(".overview-filters");
  function setFilters(open) {
    filterPanel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
  }
  toggle.onclick = () => setFilters(filterPanel.hidden);
  setFilters(
    ["unitId", "areaId", "since", "until", "groupName"].some((k) =>
      Boolean(q[k]),
    ),
  );
  U.submit(document.querySelector("#overviewfilter"), (v) => { clearSelectionNotice(document.querySelector("#statdetail")); go("overview", v); });
  mapView(document.querySelector("#overviewmap"), {
    areas: d.areas.map((a) => ({
      geometry: a.geometry,
      name: a.title,
      pick: () => go("overview", { ...q, areaId: a.id, page: 1 }),
    })),
    points: [
      ...d.areas.map((a) => ({
        xy: [a.lng, a.lat],
        label: a.title + " · " + a.observations + " 条观察",
        pick: () => go("overview", { ...q, areaId: a.id, page: 1 }),
      })),
      ...(d.positions || []).map((pos) => ({
        xy: [pos.longitude, pos.latitude],
        label: (pos.species || "待鉴定") + " · " + pos.source,
        color: "#ae6230",
        pick: () => go("item/" + pos.id),
      })),
    ],
  });
  mountOverviewSamples(d, q);
}
