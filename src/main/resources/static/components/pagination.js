import { nfmt } from "../ui.js";

export function pager({ page = 1, size = 10, total = 0, maxSize = 100 }) {
  const last = Math.max(1, Math.ceil(total / size));
  const sizes = [...new Set([8, 10, 20, 50, size])].filter(n => n <= maxSize).sort((a, b) => a - b);
  return '<div class="pager"><span>共 ' + nfmt(total) + ' 条 · 第 ' + page + ' / ' + last +
    ' 页</span><div class="toolbar"><button data-prev ' + (page <= 1 ? "disabled" : "") +
    '>上一页</button><button data-next ' + (page >= last ? "disabled" : "") +
    '>下一页</button><label>每页 <select data-size>' +
    sizes.map(n => '<option ' + (n === size ? "selected" : "") + '>' + n + '</option>').join("") +
    '</select> 条</label></div></div>';
}

export function bindPager(parent, { page = 1, size = 10 }, onPage) {
  parent.querySelector("[data-prev]").onclick = () => onPage(page - 1, size);
  parent.querySelector("[data-next]").onclick = () => onPage(page + 1, size);
  parent.querySelector("[data-size]").onchange = event => onPage(1, Number(event.target.value));
}
