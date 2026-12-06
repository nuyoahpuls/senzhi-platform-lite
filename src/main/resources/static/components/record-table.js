import { html, removeRows, toast } from "../ui.js";
import { bindPager, pager } from "./pagination.js";

const readOnly = "当前权限或记录状态不允许删除";
const all = '<input type="checkbox" data-all aria-label="全选本页">';

function verb(action) { return action ? (action.verb || "移出") : "删除"; }

function toolbar(action, cards) {
  return '<div class="toolbar selection-tools"><label class="' + (cards ? '' : 'mobileSelect') + '">' +
    all + ' 全选本页</label><span data-count aria-live="polite">已选 0 条</span>' +
    '<button type="button" class="danger" data-batch disabled>批量' + html(verb(action)) +
    '</button><small data-hint aria-live="polite"></small></div>';
}

function checkbox(row) {
  return '<input type="checkbox" data-row="' + Number(row.id) + '" aria-label="选择' +
    html(row.title || row.name || ("记录 " + row.id)) + '">';
}

function single(row, action) {
  return '<button type="button" data-del="' + Number(row.id) + '"' +
    (action?.can(row) ? '' : ' disabled title="' + readOnly + '"') + '>' + html(verb(action)) + '</button>';
}

export function clearSelectionNotice(parent) {
  if (parent?.querySelector("[data-row]:checked")) toast("已清空本页选择");
}

function bind(parent, kind, result, onPage, after, action) {
  const boxes = [...parent.querySelectorAll("[data-row]")];
  const allowed = new Set(result.rows.filter(r => action?.can(r)).map(r => Number(r.id)));
  const selected = () => [...new Set(boxes.filter(b => b.checked).map(b => Number(b.dataset.row)))];
  const batch = parent.querySelector("[data-batch]");
  function update() {
    const ids = selected();
    const blocked = ids.some(id => !allowed.has(id));
    parent.querySelector("[data-count]").textContent = "已选 " + ids.length + " 条";
    batch.disabled = !ids.length || blocked;
    parent.querySelector("[data-hint]").textContent = !allowed.size && boxes.length ? readOnly :
      blocked ? "所选记录中含只读项，请取消勾选这些项后再操作" : "";
    for (const box of parent.querySelectorAll("[data-all]")) {
      box.disabled = !boxes.length;
      box.checked = !!boxes.length && boxes.every(b => b.checked);
      box.indeterminate = ids.length > 0 && !box.checked;
    }
  }
  boxes.forEach(b => b.onchange = update);
  for (const toggle of parent.querySelectorAll("[data-all]")) toggle.onchange = () => {
    boxes.forEach(b => b.checked = toggle.checked);
    update();
  };
  for (const b of parent.querySelectorAll("[data-del]:not(:disabled)"))
    b.onclick = () => removeRows(kind, [Number(b.dataset.del)], after, action.verb);
  batch.onclick = () => { if (!batch.disabled) removeRows(kind, selected(), after, action.verb); };
  update();
  bindPager(parent, result, (page, size) => {
    clearSelectionNotice(parent);
    onPage(page, size);
  });
}

export function table(parent, kind, result, columns, onPage, after, action) {
  const body = result.rows.map(row => '<tr class="selectable-row" data-record-id="' + row.id +
    '"><td class="selectcol">' + checkbox(row) + '</td>' +
    columns.map(([label, render], i) => '<td class="' + (i ? "" : "maincell") + '" data-label="' +
      html(label) + '">' + render(row) + '</td>').join("") + '<td class="actioncell">' +
    single(row, action) + '</td></tr>').join("");
  parent.innerHTML = toolbar(action, false) + '<div class="tablewrap"><table><thead><tr><th class="selectcol">' +
    all + '</th>' + columns.map(([label]) => '<th scope="col">' + html(label) + '</th>').join("") +
    '<th scope="col">操作</th></tr></thead><tbody>' + body + '</tbody></table></div>' +
    (body ? '' : '<div class="empty">没有符合条件的记录</div>') + pager(result);
  bind(parent, kind, result, onPage, after, action);
}

export function cards(parent, kind, result, render, listClass, onPage, after, action, empty) {
  parent.innerHTML = toolbar(action, true) + (result.rows.length ?
    '<ul class="selectable-cards ' + listClass + '">' + result.rows.map((row, index) =>
      '<li class="selectable-card">' + checkbox(row) + '<div>' + render(row, index) +
      '</div>' + single(row, action) + '</li>').join("") + '</ul>' :
    '<div class="empty">' + html(empty || "没有符合条件的记录") + '</div>') + pager(result);
  bind(parent, kind, result, onPage, after, action);
}
