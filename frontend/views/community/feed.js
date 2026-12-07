import { renderTemplate } from "../../templates.js";
import { cards, clearSelectionNotice } from "../../components/record-table.js";
import * as U from "../../ui.js";
import { categories, postCard, postLink, bindReactions } from "./cards.js";
const h = U.html;
export async function community(q, mark) {
  const scope = ["mine", "saved"].includes(q.scope) ? q.scope : "public";
  if (scope !== "public" && !U.who.id) {
    U.login();
    return;
  }
  const filter = {
    scope,
    category: q.category || "",
    q: q.q || "",
    sort: q.sort === "popular" ? "popular" : "latest",
    page: q.page || 1,
    size: q.size || 6,
  };
  const [data, popular] = await Promise.all([
    U.api("community/posts?" + new URLSearchParams(filter)),
    U.api("community/posts?sort=popular&size=3"),
  ]);
  if (mark !== U.epoch) return;
  const link = (change) =>
    U.url("community", { ...filter, page: 1, ...change });
  const tabs = [
    ["public", "社区广场"],
    ["mine", "我的发布"],
    ["saved", "收藏的帖子"],
  ];
  const counts = Object.fromEntries(
    data.topics.map((t) => [t.category, t.amount]),
  );
  U.setRoot(
    renderTemplate("community/community-forum", {
      ref: U.ref("#new/post", "＋ 发布分享", "primary"),
      tabs: tabs
        .map(([s, l]) =>
          renderTemplate("community/community", {
            url: h(U.url("community", s === "public" ? {} : { scope: s })),
            s: s === scope ? 'aria-current="page"' : "",
            l,
          }),
        )
        .join(""),
      items: ["", ...categories]
        .map((v) =>
          renderTemplate("community/community-2", {
            link: h(link({ category: v })),
            v: v === filter.category ? 'aria-current="true"' : "",
            v2: h(v || "全部"),
          }),
        )
        .join(""),
      q: filter.q
        ? renderTemplate("community/community-forum-summary", {
            q: h(filter.q),
            total: U.nfmt(data.total),
            ref: U.ref(link({ q: "" }), "清除搜索"),
          })
        : "",
      searchIcon: U.icon("search"),
      q2: h(filter.q),
      categories: categories
        .map((t) =>
          renderTemplate("community/community-topic-link", {
            link: h(link({ category: t })),
            t: h(t),
            counts: U.nfmt(counts[t]),
          }),
        )
        .join(""),
      length: popular.rows.length
        ? renderTemplate("community/community-3", {
            rows: popular.rows
              .map((p) =>
                renderTemplate("community/community-hot-thread", {
                  postLink: postLink(p.id),
                  title: h(p.title),
                  author: h(p.author),
                  likes: U.nfmt(p.likes),
                  comments: U.nfmt(p.comments),
                }),
              )
              .join(""),
          })
        : "",
      role: U.role("ADMIN", "SUPER")
        ? renderTemplate("community/community-4", {
            ref: U.ref("#list/post?space=work", "帖子管理"),
            ref2: U.ref("#list/comment?space=work", "评论管理"),
          })
        : "",
    }),
  );
  const host = document.querySelector(".forum"),
    select = host.querySelector("[data-sort]");
  const list = host.querySelector("#community-list");
  cards(
    list,
    "post",
    { ...data, maxSize: 30 },
    (row, index) => postCard(row, !index && data.page === 1),
    "forum-post-list",
    (page, size) => U.go("community", { ...filter, page, size }),
    U.refresh,
    scope === "mine"
      ? {
          can: (row) => ["草稿", "退回修改"].includes(row.state),
          verb: "删除帖子",
        }
      : null,
    scope === "saved" ? "还没有符合条件的收藏" : "没有符合条件的分享",
  );
  host
    .querySelector(".forum-filters")
    .addEventListener("change", () => clearSelectionNotice(list));
  host
    .querySelector(".forum-search")
    .addEventListener("submit", () => clearSelectionNotice(list));
  host.querySelector(".forum-pills").addEventListener("click", (e) => {
    if (e.target.closest("a")) clearSelectionNotice(list);
  });
  select.value = filter.sort;
  select.onchange = () =>
    U.go("community", { ...filter, sort: select.value, page: 1 });
  U.submit(host.querySelector(".forum-search"), (v) =>
    U.go("community", { ...filter, q: v.q.trim(), page: 1 }),
  );
  bindReactions(host, (kind, active) => {
    if (scope === "saved" && kind === "bookmark" && !active) U.refresh();
  });
}
