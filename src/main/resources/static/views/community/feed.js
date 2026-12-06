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
    '<div class="forum"><header class="forum-header"><h1>观察社区</h1>' +
      U.ref("#new/post", "＋ 发布分享", "primary") +
      "</header>" +
      '<nav class="forum-tabs" aria-label="社区栏目">' +
      tabs
        .map(
          ([s, l]) =>
            '<a href="' +
            h(U.url("community", s === "public" ? {} : { scope: s })) +
            '" ' +
            (s === scope ? 'aria-current="page"' : "") +
            ">" +
            l +
            "</a>",
        )
        .join("") +
      "</nav>" +
      '<div class="forum-grid"><section class="forum-feed"><div class="forum-filters"><div class="forum-pills">' +
      ["", ...categories]
        .map(
          (v) =>
            '<a href="' +
            h(link({ category: v })) +
            '" ' +
            (v === filter.category ? 'aria-current="true"' : "") +
            ">" +
            h(v || "全部") +
            "</a>",
        )
        .join("") +
      '</div><select aria-label="帖子排序" data-sort><option value="latest">最新发布</option><option value="popular">热门讨论</option></select></div>' +
      (filter.q
        ? '<p class="forum-summary">“' +
          h(filter.q) +
          "” · " +
          U.nfmt(data.total) +
          " 篇 " +
          U.ref(link({ q: "" }), "清除搜索") +
          "</p>"
        : "") +
      '<div id="community-list"></div>' +
      "</section>" +
      '<aside class="forum-aside"><form class="forum-search" role="search">' +
      U.icon("search") +
      '<input aria-label="搜索帖子" maxlength="120" name="q" value="' +
      h(filter.q) +
      '" placeholder="搜索帖子或作者"><button>搜索</button></form>' +
      "<section><h2>讨论主题</h2>" +
      categories
        .map(
          (t) =>
            '<a class="topic-link" href="' +
            h(link({ category: t })) +
            '"><span>' +
            h(t) +
            "</span><small>" +
            U.nfmt(counts[t]) +
            " 篇</small></a>",
        )
        .join("") +
      "</section>" +
      (popular.rows.length
        ? "<section><h2>热门讨论</h2>" +
          popular.rows
            .map(
              (p) =>
                '<a class="hot-thread" href="' +
                postLink(p.id) +
                '"><b>' +
                h(p.title) +
                "</b><small>" +
                h(p.author) +
                " · " +
                U.nfmt(p.likes) +
                " 赞 · " +
                U.nfmt(p.comments) +
                " 条讨论</small></a>",
            )
            .join("") +
          "</section>"
        : "") +
      (U.role("ADMIN", "SUPER")
        ? "<section><h2>内容管理</h2>" +
          U.ref("#list/post?space=work", "帖子管理") +
          " · " +
          U.ref("#list/comment?space=work", "评论管理") +
          "</section>"
        : "") +
      "</aside></div></div>",
  );
  const host = document.querySelector(".forum"),
    select = host.querySelector("[data-sort]");
  const list = host.querySelector("#community-list");
  cards(list, "post", { ...data, maxSize: 30 }, (row, index) => postCard(row, !index && data.page === 1),
    "forum-post-list", (page, size) => U.go("community", { ...filter, page, size }), U.refresh,
    scope === "mine" ? { can: row => ["草稿", "退回修改"].includes(row.state), verb: "删除帖子" } : null,
    scope === "saved" ? "还没有符合条件的收藏" : "没有符合条件的分享");
  host.querySelector(".forum-filters").addEventListener("change", () => clearSelectionNotice(list));
  host.querySelector(".forum-search").addEventListener("submit", () => clearSelectionNotice(list));
  host.querySelector(".forum-pills").addEventListener("click", e => { if (e.target.closest("a")) clearSelectionNotice(list); });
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
