import { renderTemplate } from "./templates.js";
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
  return renderTemplate("records/filter-box-filters", {
    q: h(q.q || ""),
    showState:
      showState && statusOpts[kind]
        ? renderTemplate("records/filter-box-2", {
            statusOpts: statusOpts[kind]
              .map((s) =>
                renderTemplate("records/filter-box", {
                  state: q.state === s ? "selected" : "",
                  s,
                }),
              )
              .join(""),
          })
        : "",
    extra,
    includes: !["account", "log"].includes(kind)
      ? renderTemplate("records/filter-box-4", {
          items: [
            ["", "默认排序"],
            ["name", "名称顺序"],
            ["old", "较早记录"],
            ["updated", "最近更新"],
          ]
            .map(([k, t]) =>
              renderTemplate("records/filter-box-3", {
                k,
                sort: q.sort === k ? "selected" : "",
                t,
              }),
            )
            .join(""),
        })
      : "",
  });
}
function wireQuery(path, q) {
  const f = document.querySelector("#query");
  U.submit(f, (v) => {
    clearSelectionNotice(document.querySelector("#content"));
    go(path, { ...q, ...v, page: 1 });
  });
  f.querySelector("[data-clear]").onclick = () => {
    clearSelectionNotice(document.querySelector("#content"));
    const next = { ...q, page: 1 };
    for (const field of f.elements) if (field.name) delete next[field.name];
    go(path, next);
  };
}
function roleAccount(r) {
  return renderTemplate("records/role-account-tag", {
    roles: h(roles[r.role]),
  });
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
  else if (
    ["post", "question", "article", "sample", "observation"].includes(kind)
  ) {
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
    extra = renderTemplate("records/show-list-2", {
      opts: opts
        .map((s) =>
          renderTemplate("records/show-list", {
            category: q.category === s ? "selected" : "",
            s,
          }),
        )
        .join(""),
    });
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
    extra = renderTemplate("records/show-list-3", {
      since: h(q.since),
      until: h(q.until),
    });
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
      ["执行身份", (r) => h((r.actor || "") + " · " + U.roleIdentity(r))],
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
      ...(data.rows.some((r) => r.canAuthorize)
        ? [
            [
              "授权",
              (r) =>
                r.canAuthorize
                  ? renderTemplate("records/show-list-4", { id: r.id })
                  : "",
            ],
          ]
        : []),
    ];
  if (kind === "area")
    cols.splice(1, 0, [
      "区内任务数",
      (r) =>
        ref(
          url("list/task", { areaId: r.id, space: "work" }),
          String(r.details.taskCount),
        ),
    ]);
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
    (canCreate(kind) &&
    (kind !== "flight" || q.taskId) &&
    (work || ["post", "sample", "question", "observation"].includes(kind))
      ? renderTemplate("records/show-list-primary", {
          url: h(url("new/" + kind, q)),
          plusIcon: U.icon("plus"),
          work: work
            ? "新增" + h(names[kind])
            : {
                question: "向专家提问",
                sample: "上传样本",
                observation: "记录观察",
              }[kind] || "发布分享",
        })
      : "") +
    (kind === "identify" ? ref("#identify/image", "提交识别", "primary") : "") +
    (kind === "session" ? ref("#chat", "发起会话", "primary") : "") +
    (kind === "task" && role("WORKER", "MANAGER", "SUPER")
      ? ref(url("export", q), "成果筛选与导出", "btn")
      : "") +
    (kind === "area" ? renderTemplate("records/show-list-showmap") : "");
  setRoot(
    renderTemplate("records/show-list-panel", {
      head: head(names[kind] || kind, "", menu),
      filterBox: filterBox(kind, q, extra, work),
    }),
  );
  wireQuery(path, q);
  const host = document.querySelector("#listing");
  const paginate = (p, size) => pageGo(path, q, p, size);
  if (
    !work &&
    ["article", "question", "observation", "sample", "relation"].includes(kind)
  ) {
    publicResources(host, kind, data, paginate);
    return;
  }
  table(
    host,
    kind,
    data,
    cols,
    paginate,
    refresh,
    listAction(kind, data, q, work),
  );
  if (kind === "area") {
    const mapHost = document.querySelector("#areamap");
    const show = async () => {
      if (!data.rows.length) {
        mapHost.textContent = "当前条件下没有作业区";
        return;
      }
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
            ? ch.units.filter((unit) => unit.id === U.who.unitId)
            : ch.units;
          dialogForm(
            "调整 " + r.name + " 的授权",
            [
              ...(r.protectedSuper
                ? []
                : [
                    [
                      "role",
                      "角色",
                      "select",
                      allowed.map((k) => [k, roles[k]]),
                    ],
                  ]),
              [
                "unitId",
                "所属单位",
                "select",
                [
                  ...(!role("MANAGER") || r.unit_id === U.who.unitId
                    ? [["", "无"]]
                    : []),
                  ...units.map((x) => [x.id, x.title]),
                ],
              ],
              ...(!role("MANAGER") && !r.protectedSuper
                ? [["active", "账号有效", "check"]]
                : []),
            ],
            async (v) => {
              await api("account/" + r.id, {
                ...v,
                expectedRole: r.role,
                expectedUnit: r.unit_id,
                expectedActive: r.active,
              });
              if (r.id === U.who.id) U.user(await api("me"));
            },
            { role: r.role, active: r.active, unitId: r.unit_id },
          );
        })),
  );
}
function treeShell(content) {
  return renderTemplate("atlas/tree-shell-atlas", {
    searchIcon: U.icon("search"),
    treeIcon: U.icon("tree"),
    content,
  });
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
        (x.label === x.latin ? "学名 " : "") +
          x.label +
          (isSpecies ? "" : " · " + n(x.amount)),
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
      container.innerHTML = renderTemplate("atlas/load");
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
  const filter = renderTemplate("atlas/show-atlas", {
    items: ["动物", "植物"]
      .map((g) =>
        renderTemplate("atlas/filter", {
          category: q.category === g ? "selected" : "",
          g,
        }),
      )
      .join(""),
    items2: [
      ["", "全部资料"],
      ["full", "四项齐全"],
      ["intro", "有中文介绍"],
      ["habitat", "有生境"],
      ["morphology", "有形态特征"],
      ["photo", "有本地照片"],
      ["audio", "有野外鸟声"],
      ["pending", "四项待补录"],
    ]
      .map(([v, l]) =>
        renderTemplate("atlas/filter-2", {
          v,
          coverage: q.coverage === v ? "selected" : "",
          l,
        }),
      )
      .join(""),
  });
  setRoot(
    treeShell(
      renderTemplate("atlas/show-atlas-panel", {
        head: head(
          manage ? "物种资料管理" : "物种图鉴",
          path.map((x) => x.label).join(" / "),
          renderTemplate("atlas/show-atlas-btn-2", {
            downloadIcon: U.icon("download"),
            coverage:
              q.coverage === "audio"
                ? renderTemplate("atlas/show-atlas-btn")
                : "",
            manage: manage
              ? renderTemplate("atlas/show-atlas-primary", {
                  plusIcon: U.icon("plus"),
                })
              : "",
          }),
        ),
        filterBox: filterBox("species", q, filter),
      }),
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
          renderTemplate("atlas/show-atlas-latin", {
            ref: ref(url("item/" + r.id, scope), r.title),
            latin: h(r.details.latin),
          }),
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
    ? renderTemplate("atlas/textblock-section", { k: h(k), v: h(v) })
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
      ? renderTemplate("atlas/note-bibliography", {
          length: row.bibliography.length,
          bibliography: row.bibliography
            .map((x) => renderTemplate("atlas/bib", { x: h(x) }))
            .join(""),
        })
      : "";
    return renderTemplate("atlas/note-factsource", {
      value: h(row.value),
      url: row.url ? ext(row.url, row.name || "来源条目") : h(row.name),
      url2: row.url
        ? renderTemplate("atlas/note", {
            items: [
              sourceType(row.url),
              row.attribution,
              row.license,
              row.simplified_display && "本条资料经简体转写",
              row.basis,
              row.matched_name && "来源学名 " + row.matched_name,
            ]
              .filter(Boolean)
              .map(h)
              .join(" · "),
          })
        : "",
      bib,
    });
  };
  let body = sources.length
    ? note(sources[0])
    : renderTemplate("atlas/profile-field-muted", { title: h(title) });
  if (sources.length > 1)
    body += renderTemplate("atlas/profile-field-morefacts", {
      length: sources.length - 1,
      sources: sources.slice(1).map(note).join(""),
    });
  return renderTemplate("atlas/profile-field-section", {
    field,
    title: h(title),
    body,
  });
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
  return renderTemplate("atlas/seasonal-and-versions-evidence", {
    reduce: total.reduce((a, b) => a + b, 0),
    some: total.some(Boolean)
      ? renderTemplate("atlas/seasonal-and-versions-months", {
          total: total
            .map((n, i) =>
              renderTemplate("atlas/seasonal-and-versions", {
                notes: h(notes[i].join(" / ")),
                n,
                n2: Math.round((52 * n) / Math.max(...total)),
                i: i + 1,
              }),
            )
            .join(""),
          sources: e.sources
            .map((r) =>
              renderTemplate("atlas/seasonal-and-versions-line", {
                ext: U.ext(
                  r.source,
                  String(r.observed).slice(0, 10) + " · " + r.phase,
                ),
                observer: h(r.observer),
                license: h(r.license),
              }),
            )
            .join(""),
        })
      : renderTemplate("atlas/seasonal-and-versions-2"),
    length: e.revisions.length,
    revisions:
      e.revisions
        .map((r) =>
          renderTemplate("atlas/seasonal-and-versions-4", {
            actor: h(r.actor),
            time: h(U.date(r.time)),
            changes: r.changes
              .map((c) =>
                renderTemplate("atlas/seasonal-and-versions-3", {
                  names: h(names[c.field] || c.field),
                  before: h(c.before || "原为空"),
                  after: h(c.after || "已清空"),
                }),
              )
              .join(""),
          }),
        )
        .join("") || renderTemplate("atlas/seasonal-and-versions-5"),
  });
}
async function speciesDetail(d, q, mark) {
  const manage = atlasManagement(q);
  const scope = manage ? { space: "work" } : {};
  const r = d.row,
    x = r.details,
    filter = { speciesId: r.id },
    [samples, obs, refs] = await Promise.all([
      api(
        "list/sample?" +
          new URLSearchParams({ ...filter, size: 6, publicOnly: !manage }),
      ),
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
      renderTemplate("atlas/species-detail-detail", {
        path: d.path
          .map((a) =>
            ref(
              a.rank === "种"
                ? url("item/" + a.id, scope)
                : url("atlas", { ...scope, taxonId: a.id }),
              a.label,
            ),
          )
          .join(" / "),
        category: h(r.category),
        title: h(r.title),
        latin: h(x.latin),
        authority: h(x.authority || ""),
        assetId: r.assetId
          ? renderTemplate("atlas/species-detail-species-cover", {
              assetId: r.assetId,
              assetId2: r.assetId,
              title: h(r.title),
              url: d.cover?.url
                ? ext(d.cover.url, d.cover.credit || "照片出处")
                : h(d.cover?.credit || "本地照片"),
            })
          : "",
        birdRecordings: birdRecordings(d.birdRecordings, r.title),
        seasonalAndVersions: seasonalAndVersions(d.evidence),
        profileField: profileField("物种介绍", "summary", r.body, profiles),
        profileField2: profileField("生境", "habitat", x.habitat, profiles),
        profileField3: profileField(
          "形态特征",
          "morphology",
          x.traits,
          profiles,
        ),
        length: (d.vouchers || []).length
          ? renderTemplate("atlas/species-detail-section", {
              vouchers: d.vouchers
                .map((v) =>
                  renderTemplate("atlas/species-detail", {
                    summary: h(v.summary),
                    ext: ext(v.url, v.name),
                    sourceType: h(sourceType(v.url)),
                    attribution: h(v.attribution),
                  }),
                )
                .join(""),
            })
          : "",
        kv: kv([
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
            .map((a) => [
              "分类中文名",
              ext(a.label_source, a.label + " · " + a.latin),
            ]),
          ...profiles
            .filter((v) => v.vernacular)
            .map((v) => [
              "来源中文名",
              h(v.vernacular) + " · " + ext(v.url, v.name),
            ]),
          ["名录编号", h(d.taxonomy.external_key)],
          ["异名", h(d.taxonomy.aliases || "未收录")],
        ]),
        total: !samples.total
          ? renderTemplate("atlas/species-detail-muted")
          : "",
        listLink: listLink(
          "sample",
          { ...filter, category: "图像" },
          "图像 " + d.imageCount,
        ),
        listLink2: listLink(
          "sample",
          { ...filter, category: "音频" },
          "音频 " + d.audioCount,
        ),
        listLink3: listLink(
          "observation",
          { ...filter, publicOnly: true },
          "公开观察 " + obs.total,
        ),
        rows: samples.rows
          .map((m) =>
            renderTemplate("atlas/species-detail-3", {
              id: m.id,
              category:
                m.category === "图像"
                  ? renderTemplate("atlas/species-detail-2", {
                      assetId: m.assetId,
                      title: h(m.title),
                    })
                  : U.icon("sound"),
              title: h(m.title),
            }),
          )
          .join(""),
        q: h(q.q || ""),
      }),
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
          renderTemplate("atlas/species-detail-4", {
            ext: ext(t.url, t.name),
            sourceType: h(sourceType(t.url)),
            attribution: h(t.attribution),
          }),
      ],
      ["类型", (t) => h(t.resource_type)],
      [
        "资料内容",
        (t) =>
          renderTemplate("atlas/species-detail-6", {
            items: [t.summary, t.habitat, t.morphology]
              .filter(Boolean)
              .map(h)
              .join(renderTemplate("atlas/species-detail-5")),
            license: h(t.license),
          }),
      ],
    ],
    (p, s) => pageGo("item/" + r.id, q, p, s),
    refresh,
    manage ? { can: () => true } : null,
  );
  U.submit(document.querySelector("#refq"), (v) => {
    clearSelectionNotice(document.querySelector("#refs"));
    go("item/" + r.id, { ...q, ...v, page: 1 });
  });
  await tree(r.id, scope);
}
function actionButton(target, r, cmd, label, defs = [], defaults = {}) {
  target.append(
    btn(label, async () => {
      if (defs.length) {
        const leavesQueue =
          cmd === "reject" &&
          role("EXPERT") &&
          ["question", "review"].includes(r.kind);
        dialogForm(
          label,
          defs,
          async (v) => {
            await api("action/" + r.id + "/" + cmd, v);
            toast("已" + label);
          },
          defaults,
          leavesQueue
            ? () =>
                U.replaceRoute("list/" + r.kind, {
                  assigned: true,
                  space: "work",
                })
            : refresh,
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
  const options = [
    ["", "请选择物种"],
    ...species.map((s) => [s.id, s.title + " · #" + s.id]),
  ];
  if (row.speciesId && !options.some(([id]) => id === row.speciesId))
    options.push([
      row.speciesId,
      (row.speciesName || "图鉴物种") + " · #" + row.speciesId,
    ]);
  const target = counting ? "reviewedCount" : "speciesId";
  const form = dialogForm(
    "提交专业答复",
    [
      ...reason,
      ["verdict", "结论", "select", ["确认", "暂不能确定"]],
      counting
        ? [target, "专家核定数量", "number"]
        : [target, "确认物种", "select", options],
    ],
    (v) => api("action/" + row.id + "/answer", v),
    { speciesId: row.speciesId },
  );
  const field = form.elements[target];
  if (counting) {
    field.min = "0";
    field.max = "100000";
    field.step = "1";
    const caption = document.createElement("small");
    caption.textContent =
      "机器计数 " +
      detail.countReview.count +
      " 个" +
      (detail.countReview.correctedCount == null
        ? ""
        : " · 人工校正 " + detail.countReview.correctedCount + " 个");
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
    manager =
      work && (role("SUPER") || (role("MANAGER") && U.who.unitId === r.unitId)),
    expert =
      work && (role("SUPER") || (role("EXPERT") && U.who.id === r.assigneeId)),
    worker =
      work && (role("SUPER") || (role("WORKER") && U.who.id === r.assigneeId));
  const link = (k, q, l) =>
    holder.insertAdjacentHTML("beforeend", ref(url(k, q), l, "btn"));
  const ab = (cmd, label, defs = [], defaults = {}) =>
    actionButton(holder, r, cmd, label, defs, defaults);
  if (r.kind === "relation")
    link("list/relation", { q: r.title }, "查看关联物种");
  if (r.kind === "sample")
    link(
      "identify/" + (r.category === "音频" ? "audio" : "image"),
      { assetId: r.assetId },
      "用此样本识别",
    );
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
    work &&
    ["article", "relation", "unit", "setting", "taxon"].includes(r.kind) &&
    role("ADMIN", "SUPER")
  )
    link("edit/" + r.id, {}, "编辑");
  if (r.kind === "session") link("chat", { session: r.id }, "继续问答");
}
async function supplement(r) {
  const d = U.modal("补充材料", renderTemplate("records/supplement-field"));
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
      ? renderTemplate("records/media", { asset: Number(asset) })
      : renderTemplate("records/media-cover-preview", { asset: Number(asset) });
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
    renderTemplate("records/show-detail-detail", {
      head: head(names[r.kind] || r.kind),
      state: U.status(r.state),
      category: h(r.category),
      id: r.id,
      title: h(r.title),
      ownerName: h(r.ownerName),
      createdAt: h(U.date(r.createdAt)),
      textblock: textblock("记录说明", r.body),
      kv: kv(kvs),
      assetId: r.assetId
        ? renderTemplate("records/show-detail-mediawrap", {
            media: media(r.assetId, r.category),
            correctedBoxes: (x.correctedBoxes || x.boxes || [])
              .map((b) =>
                renderTemplate("records/show-detail-bbox", {
                  b: b[0] * 100,
                  b2: b[1] * 100,
                  b3: b[2] * 100,
                  b4: b[3] * 100,
                }),
              )
              .join(""),
          })
        : "",
      fileInfo: d.fileInfo
        ? renderTemplate("records/show-detail-media-note", {
            filename: h(d.fileInfo.filename),
            bytes: n(d.fileInfo.bytes),
            ext: ext(d.fileInfo.source, d.fileInfo.credit),
          })
        : "",
      files: (d.files || [])
        .filter((a) => a !== r.assetId)
        .map((a) => renderTemplate("records/show-detail-btn", { a, a2: a }))
        .join(""),
      candidates: x.candidates
        ? renderTemplate("records/show-detail", {
            mode: x.mode === "模拟结果" ? "模拟候选结果" : "模型候选结果",
            candidates: x.candidates
              .map((c) =>
                renderTemplate("records/show-detail-line", {
                  id: c.id ? item(c.id, c.name) : h(c.name),
                  model: x.model
                    ? "模型自评 "
                    : x.mode === "模拟结果"
                      ? "模拟分值 "
                      : "相似度 ",
                  score: h(c.score),
                  catalogNote: catalogNote(c),
                }),
              )
              .join(""),
          })
        : "",
      specialistResult: specialistResult(x),
      revisions: (d.revisions || [])
        .map((v) => {
          const old = v.snapshot,
            facts = old.details;
          return renderTemplate("records/show-detail-panel", {
            version: h(v.version),
            reviewer: h(v.reviewer),
            time: h(U.date(v.time)),
            reason: h(v.reason),
            kv: kv([
              ["原观察", h(old.title)],
              ["原说明", h(old.body)],
              ["数量", h(facts.quantity)],
              ["生境", h(facts.habitat)],
              ["原计划版本", h(facts.planVersion)],
              ["原计划点", h(old.pointId)],
              ["附件编号", h(old.files.join("、"))],
            ]),
          });
        })
        .join(""),
      length: children.length
        ? renderTemplate("records/show-detail-panel-2", {
            children: children
              .map((c) =>
                renderTemplate("records/show-detail-bubble", {
                  ownerName: h(c.ownerName),
                  title: h(c.title),
                  body: h(c.body),
                  assetId: c.assetId
                    ? ref("/api/file/" + c.assetId, "打开附件")
                    : "",
                  createdAt: h(U.date(c.createdAt)),
                }),
              )
              .join(""),
          })
        : "",
      length2: (d.history || []).length
        ? renderTemplate("records/show-detail-section", {
            history: d.history
              .map((v) =>
                renderTemplate("records/show-detail-line-2", {
                  name: h(v.name),
                  roleIdentity: h(U.roleIdentity(v)),
                  prev_state: v.prev_state
                    ? h(v.prev_state) + " → " + h(v.next_state)
                    : v.action_name === "create"
                      ? "创建 · " + h(v.next_state)
                      : v.next_state === "成功"
                        ? "操作已完成"
                        : h(v.next_state),
                  note: h(v.note),
                  created_at: h(U.date(v.created_at)),
                }),
              )
              .join(""),
          })
        : "",
    }),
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
  if (r.kind === "area" && role("MANAGER", "WORKER", "SUPER")) {
    const { areaLayers } = await import("./views/area-layers.js");
    await areaLayers(document.querySelector("#detailsmap"), [r], r.id);
  }
  await actions(r, d, document.querySelector("#detailactions"));
  if (r.kind === "track")
    document
      .querySelector("#detailsmap")
      .insertAdjacentHTML(
        "beforeend",
        renderTemplate("records/show-detail-meta"),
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
  setRoot(
    renderTemplate("field/show-field-results-panel", {
      head: head(
        "成果统计与导出",
        "按地域、执行方式、日期、作业人员和物种汇总任务成果。",
      ),
      ref: ref(
        "/api/export.csv?" + new URLSearchParams(filter),
        "导出当前类型 CSV",
        "btn",
      ),
      ref2: ref(
        "/api/export.csv?" + new URLSearchParams({ ...filter, kindFilter: "" }),
        "导出全部关联类型 CSV",
        "btn",
      ),
      names: h(names[filter.kindFilter]),
      counts: n(d.counts[filter.kindFilter]),
    }),
  );
  const form = document.querySelector("#exportFilters");
  U.fillForm(form, filter, {
    areaId: ch.areas,
    zoneId: ch.zones,
    workerId: ch.workers,
    kindFilter: [
      "task",
      "point",
      "observation",
      "sample",
      "flight",
      "track",
    ].map((id) => ({ id, title: names[id] })),
  });
  U.submit(form, (v) => {
    clearSelectionNotice(document.querySelector("#exportRows"));
    go("export", { ...v, page: 1 });
  });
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
    refresh,
    { can: (row) => row.canRemove, verb: "移出" },
  );
}
export async function showOverview(q, mark) {
  let d = await api("overview?" + new URLSearchParams(q)),
    ch = await U.choices();
  if (mark !== U.epoch) return;
  const ops = (rows, v) =>
    renderTemplate("admin/ops-2", {
      rows: rows
        .map((x) =>
          renderTemplate("admin/ops", {
            id: x.id,
            v: +v === x.id ? "selected" : "",
            title: h(x.title),
          }),
        )
        .join(""),
    });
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
    renderTemplate("admin/metric", { label, value, context });
  setRoot(
    renderTemplate("admin/show-overview-overview-desk", {
      gridIcon: U.icon("grid"),
      roles: h(roles[U.who.role]),
      scope: scope.map(h).join(" / "),
      role: role("SUPER") ? ref("#audit", "统计与日志", "btn") : "",
      ops: ops(ch.units, q.unitId),
      ops2: ops(ch.areas, q.areaId),
      items: ["动物", "植物"]
        .map((x) =>
          renderTemplate("admin/show-overview", {
            groupName: q.groupName === x ? "selected" : "",
            x,
          }),
        )
        .join(""),
      since: h(q.since),
      until: h(q.until),
      ref: ref("#overview", "重置"),
      metric: metric("物种总数", n(t.species), groupLabel || "当前范围无物种"),
      metric2: metric(
        "样本总数",
        n(t.sample),
        "图像 " + n(t.images) + " / 音频 " + n(t.sounds),
      ),
      metric3: metric("调查任务", n(t.task), "进行中 " + n(progress)),
      metric4: metric(
        "作业区",
        n(t.areas),
        "分区 " + n(t.zone) + " / 计划点 " + n(t.point),
      ),
      metric5: metric("观察记录", n(t.observation), "已通过 " + n(t.approved)),
      metric6: metric(
        "单位 / 用户",
        n(t.units) + " / " + n(t.users),
        "统计时间 " + h(U.date(d.time)),
      ),
      ringTotal,
      stops: stops ? "conic-gradient(" + stops + ")" : "#dde6dc",
      ringTotal2: n(ringTotal),
      states:
        d.states
          .map((x, i) =>
            renderTemplate("admin/show-overview-2", {
              amount: x.amount ? "" : ' class="zero"',
              palette: palette[i % palette.length],
              label: h(x.label),
              amount2: n(x.amount),
            }),
          )
          .join("") || "当前范围暂无任务",
      ref2: ref(
        url("list/sample", { ...q, unknown: true }),
        "待鉴定样本 " + n(d.unknown),
      ),
      ref3: ref(
        "/api/export.csv?" + new URLSearchParams(q),
        "导出调查成果 CSV",
      ),
      routes: n(t.routes),
      posts: n(t.posts),
      questions: n(t.questions),
      pending: n(t.pending),
    }),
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
  U.submit(document.querySelector("#overviewfilter"), (v) => {
    clearSelectionNotice(document.querySelector("#statdetail"));
    go("overview", v);
  });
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
