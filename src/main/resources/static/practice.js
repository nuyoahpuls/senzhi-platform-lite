import { html } from "./ui.js";
import { table } from "./components/record-table.js";
const host = document.querySelector("#practice-list");
function render(section) {
  const rows = [...section.querySelectorAll("li[data-id]")].map((li) => ({
    id: Number(li.dataset.id),
    title: li.querySelector("a").textContent,
    state: li.querySelector("span").textContent,
  }));
  table(
    host,
    "observation",
    {
      rows,
      total: +section.dataset.total,
      page: +section.dataset.page,
      size: +section.dataset.size,
    },
    [
      [
        "观察",
        (r) => '<a href="/#item/' + r.id + '">' + html(r.title) + "</a>",
      ],
      ["状态", (r) => html(r.state)],
      [
        "草稿",
        (r) =>
          r.state === "草稿"
            ? '<a href="/practice/observations?edit=' + r.id + '">编辑</a>'
            : "—",
      ],
    ],
    (page, size) => {
      const url = new URL(location.href);
      url.searchParams.set("page", page);
      url.searchParams.set("size", size);
      location.assign(url);
    },
    async () => {
      const response = await fetch(location.href);
      const doc = new DOMParser().parseFromString(
        await response.text(),
        "text/html",
      );
      const fresh = doc.querySelector("#practice-list");
      if (fresh) render(fresh);
      else location.reload();
    },
    { can: row => row.state === "草稿", verb: "删除观察" },
  );
}
render(host);
