import * as U from "./ui.js";
import { clearSelectionNotice, table } from "./components/record-table.js";
const h = U.html;
function options(entries, selected) {
  return entries
    .map(
      ([v, t]) =>
        '<option value="' +
        h(v) +
        '" ' +
        (String(selected ?? "") === String(v) ? "selected" : "") +
        ">" +
        h(t) +
        "</option>",
    )
    .join("");
}
const actions = {
  create: "创建业务记录",
  edit: "编辑业务记录",
  act: "执行业务操作",
  identify: "提交识别",
  ask: "提交智能问答",
  authorize: "处理账号授权",
  reviewResult: "申请识别复核",
  maintain: "维护分类与物种",
};
const statesText = (r) =>
  (r.prev_state ? r.prev_state + " → " : "") + (r.next_state || "");
export async function auditDesk(q, mark) {
  if (!U.who.id) {
    U.go("login", { next: "audit" });
    return;
  }
  if (!U.role("SUPER", "ADMIN"))
    throw Error("角色授权与平台日志仅向系统管理员开放");
  const [users, choices] = await Promise.all([
    U.api("list/account?size=30"),
    U.choices(),
  ]);
  let initial = q.account
    ? users.rows.find((u) => u.id === +q.account)
    : users.rows.find((u) => u.login === "expert01");
  if (!initial && q.account)
    initial = (await U.api("list/account?id=" + Number(q.account))).rows[0];
  if (mark !== U.epoch) return;
  U.setRoot(
    '<div class="audit-desk"><header class="service-title"><div><span class="module-label">' +
      U.icon("list") +
      "统计与日志</span><h1>角色授权及操作追踪</h1></div>" +
      (U.role("SUPER")
        ? U.ref("#overview", "数据概览", "btn quiet")
        : U.ref("#workspace", "管理工作台", "btn quiet")) +
      '</header><section class="audit-card"><header class="card-title"><h2>角色授权</h2>' +
      U.ref("#list/account?space=work", "账号与单位 →") +
      "</header>" +
      '<div class="account-finder"><label>查找用户<input type="search" id="aud-find" maxlength="100" placeholder="输入账号或姓名"></label><label>授权对象<select id="aud-user"></select></label></div>' +
      '<div class="account-summary" aria-live="polite"></div><form class="authorization-form"><label>角色<select name="role"></select></label><label>所属单位<select name="unitId"></select></label><label>账号状态<select name="active"><option value="1">已启用</option><option value="0">已停用</option></select></label><button type="submit" class="primary">保存授权</button></form><output data-authorized role="status"></output></section>' +
      '<section class="audit-card"><header class="card-title"><h2>关键业务操作日志</h2><button type="button" data-reload>刷新日志</button></header>' +
      '<form class="audit-filters"><label>操作人或业务<input type="search" name="q" placeholder="账号、姓名、操作或对象" maxlength="100"></label><label>从<input type="date" name="since"></label><label>至<input type="date" name="until"></label><label>日志类型<select name="view"><option value="business">关键业务</option><option value="all">全部操作（含登录）</option><option value="archived">已归档日志</option></select></label><label>记录范围<select name="scope"><option value="">全部业务</option><option value="target">所选账号的授权变更</option><option value="actor">所选账号执行的操作</option></select></label><button type="submit">筛选</button></form><div id="audit-log"></div><p class="audit-note">在“已归档日志”中可查看归档记录。</p></section></div>',
  );
  const root = document.querySelector(".audit-desk"),
    search = root.querySelector("#aud-find"),
    picker = root.querySelector("#aud-user"),
    auth = root.querySelector(".authorization-form"),
    filters = root.querySelector(".audit-filters"),
    summary = root.querySelector(".account-summary"),
    out = root.querySelector("[data-authorized]");
  let accounts = users.rows.slice(),
    current = null,
    accountRequest = 0,
    logRequest = 0,
    searchTimer,
    page = 1,
    size = 10;
  for (const key of ["q", "since", "until", "scope", "view"])
    if (q[key]) filters.elements[key].value = q[key];
  function fillUsers(rows, prefer) {
    accounts = rows;
    picker.innerHTML = options(
      rows.map((r) => [r.id, r.login + " · " + r.name]),
      prefer,
    );
    current = rows.find((r) => r.id === Number(picker.value)) || null;
    showUser();
  }
  function showUser() {
    if (!current) {
      summary.textContent = "没有匹配的账号";
      auth.hidden = true;
      return;
    }
    auth.hidden = !current.canAuthorize;
    const protectedSuper = current.protectedSuper;
    for (const control of [auth.elements.role, auth.elements.active]) {
      control.closest("label").hidden = protectedSuper;
      control.disabled = protectedSuper;
    }
    const permitted = Object.keys(U.roles).filter(
      (r) =>
        r !== "GUEST" &&
        (U.role("SUPER") ||
          !["ADMIN", "SUPER"].includes(r) ||
          r === current.role),
    );
    auth.elements.role.innerHTML = options(
      permitted.map((r) => [r, U.roles[r]]),
      current.role,
    );
    auth.elements.unitId.innerHTML = options(
      [["", "无所属单位"], ...choices.units.map((u) => [u.id, u.title])],
      current.unit_id,
    );
    auth.elements.active.value = current.active ? "1" : "0";
    summary.innerHTML =
      "<b>" +
      h(current.login) +
      "</b> " +
      h(current.name) +
      ' <span class="state-chip">' +
      h(U.roles[current.role]) +
      "</span> <span>" +
      h(
        current.certification_status
          ? "专家状态 · " + current.certification_status
          : current.active
            ? "账号已启用"
            : "账号已停用",
      ) +
      "</span>";
  }
  async function loadLog() {
    const request = ++logRequest,
      f = U.formData(filters),
      params = new URLSearchParams({
        q: f.q,
        since: f.since,
        until: f.until,
        businessOnly: f.view === "business",
        archived: f.view === "archived",
        page,
        size,
      });
    if (f.scope && current)
      params.set(
        f.scope === "target" ? "targetAccountId" : "actorId",
        current.id,
      );
    if (f.scope && !current) {
      root.querySelector("#audit-log").textContent = "请先选择一个账号";
      return;
    }
    const data = await U.api("list/log?" + params);
    if (request !== logRequest || !root.isConnected) return;
    page = data.page;
    table(
      root.querySelector("#audit-log"),
      "log",
      data,
      [
        ["操作时间", (r) => h(U.date(r.created_at))],
        [
          "操作人",
          (r) =>
            "<b>" +
            h(r.actor_login || r.actor || "系统") +
            "</b><small>" +
            h(r.actor || "") +
            " · " +
            h(U.roleIdentity(r)) +
            "</small>",
        ],
        ["业务行为", (r) => h(actions[r.action_name] || r.action_name)],
        [
          "对象 / 结果",
          (r) =>
            "<span>" +
            h(
              U.names[r.business_kind || r.object_type] || r.object_type || "",
            ) +
            (r.object_id ? " #" + Number(r.object_id) : "") +
            "</span><small>" +
            h(statesText(r)) +
            (r.object_title ? " · " + h(r.object_title) : "") +
            (r.note ? " · " + h(r.note) : "") +
            "</small>",
        ],
      ],
      (p, s) => {
        page = p;
        size = s;
        U.safe(loadLog);
      },
      () => U.safe(loadLog),
      { can: row => !row.archived, verb: "归档" },
    );
  }
  if (initial && !accounts.some((x) => x.id === initial.id))
    accounts.unshift(initial);
  fillUsers(accounts, initial?.id);
  picker.onchange = () => {
    current = accounts.find((r) => r.id === +picker.value);
    out.textContent = "";
    showUser();
    if (filters.elements.scope.value) {
      page = 1;
      U.safe(loadLog);
    }
  };
  search.oninput = () => {
    const request = ++accountRequest;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(
      () =>
        U.safe(async () => {
          const d = await U.api(
            "list/account?size=30&q=" + encodeURIComponent(search.value.trim()),
          );
          if (request !== accountRequest || !root.isConnected) return;
          out.textContent = "";
          fillUsers(d.rows, current?.id);
          if (filters.elements.scope.value) {
            page = 1;
            await loadLog();
          }
        }),
      180,
    );
  };
  U.submit(auth, async (v) => {
    const target = current;
    if (!target?.canAuthorize) return;
    await U.api("account/" + target.id, {
      ...(target.protectedSuper ? {} : { role: v.role, active: v.active === "1" }),
      unitId: v.unitId || null,
      expectedRole: target.role,
      expectedUnit: target.unit_id,
      expectedActive: target.active,
    });
    const fresh = (await U.api("list/account?id=" + target.id)).rows[0];
    if (!root.isConnected) return;
    if (current?.id === target.id && fresh) {
      accounts = accounts.map((r) => (r.id === fresh.id ? fresh : r));
      current = fresh;
      showUser();
    }
    out.textContent = "已保存 " + target.login + " 的授权，变更已写入日志。";
    page = 1;
    await loadLog();
    if (target.id === U.who.id) {
      U.user(await U.api("me"));
      U.refresh();
    }
  });
  U.submit(filters, async () => {
    clearSelectionNotice(root.querySelector("#audit-log"));
    page = 1;
    await loadLog();
  });
  root.querySelector("[data-reload]").onclick = () => U.safe(loadLog);
  await loadLog();
}
