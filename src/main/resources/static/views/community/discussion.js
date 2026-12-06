import * as U from "../../ui.js";
const h = U.html;
function paging(data) {
  const last = Math.ceil(data.total / data.size);
  return last <= 1
    ? ""
    : '<div class="forum-pages"><button type="button" data-page="' +
        (data.page - 1) +
        '" ' +
        (data.page <= 1 ? "disabled" : "") +
        ">上一页</button><span>" +
        data.page +
        " / " +
        last +
        '</span><button type="button" data-page="' +
        (data.page + 1) +
        '" ' +
        (data.page >= last ? "disabled" : "") +
        ">下一页</button></div>";
}
export async function discussion(host, post) {
  const endpoint = "community/posts/" + post.id + "/comments";
  let page = 1,
    request = 0;
  host.innerHTML =
    '<h2>楼层讨论</h2><div data-composer></div><div data-floors aria-live="polite"></div>';
  const floors = host.querySelector("[data-floors]");
  function compose(box, replyTo, rootId, author) {
    if (!U.who.id) {
      box.innerHTML = U.ref(
        U.url("login", { next: "thread/" + post.id + "?discussion=1" }),
        "登录后参与讨论",
        "btn",
      );
      return;
    }
    box.innerHTML =
      '<form class="forum-comment-form"><label>' +
      h(replyTo ? "回复 " + author : "发表评论") +
      '<textarea name="body" required maxlength="2000" rows="' +
      (replyTo ? 2 : 3) +
      '" placeholder="写下你的观察或问题"></textarea></label><div class="actions">' +
      (replyTo ? '<button type="button" data-cancel>取消</button>' : "") +
      '<button class="primary" type="submit">' +
      (replyTo ? "发表回复" : "发表评论") +
      "</button></div></form>";
    const form = box.querySelector("form");
    if (replyTo) {
      form.elements.body.focus();
      form.querySelector("[data-cancel]").onclick = () => { box.textContent = ""; };
    }
    U.submit(form, async (v) => {
      const result = await U.api(endpoint, { body: v.body.trim(), replyTo });
      if (!host.isConnected) return;
      form.reset();
      U.toast(replyTo ? "回复已发表" : "评论已发表");
      const count = host
        .closest(".forum-thread")
        ?.querySelector("[data-comments-total]");
      if (count)
        count.textContent = U.nfmt(
          Number(count.textContent.replace(/,/g, "")) + 1,
        );
      await load(replyTo ? page : 1000000, rootId);
      const el = host.querySelector('[data-comment="' + result.id + '"]');
      el?.scrollIntoView({ block: "nearest" });
    });
  }
  function message(row, rootId) {
    const gone = row.body == null,
      root = row.floor_no != null;
    return (
      '<article class="forum-comment ' +
      (root ? "floor" : "reply") +
      '" data-comment="' +
      row.id +
      '"><header><strong>' +
      h(gone ? "该评论已移除" : row.author) +
      "</strong>" +
      (root
        ? '<span class="floor-number">' + Number(row.floor_no) + " 楼</span>"
        : "") +
      "<time>" +
      h(U.date(row.created_at).slice(0, 16)) +
      "</time></header>" +
      (!gone
        ? "<p>" +
          (row.reply_to_id && row.reply_to_id !== rootId
            ? '<span class="mention">回复 ' +
              h(row.reply_author || "已移除的评论") +
              "　</span>"
            : "") +
          h(row.body) +
          '</p><div class="comment-tools"><button type="button" data-reply="' +
          row.id +
          '" data-root="' +
          rootId +
          '" data-author="' +
          h(row.author) +
          '">回复</button>' +
          (U.who.id > 0 && U.who.id === row.author_id
            ? '<button type="button" data-remove="' + row.id + '">删除我的评论</button>'
            : "") +
          "</div>"
        : "") +
      "<div data-inline></div></article>"
    );
  }
  async function loadReplies(box, root, p = 1) {
    const d = await U.api(endpoint + "?root=" + root + "&size=4&page=" + p);
    if (!box.isConnected) return;
    box.innerHTML = d.rows.map((c) => message(c, root)).join("") + paging(d);
    box
      .querySelectorAll("[data-page]")
      .forEach(
        (b) =>
          (b.onclick = () =>
            U.safe(() => loadReplies(box, root, +b.dataset.page))),
      );
  }
  async function load(p, focusedRoot) {
    const generation = ++request;
    const d = await U.api(endpoint + "?size=6&page=" + p);
    if (!host.isConnected || generation !== request) return;
    page = d.page;
    floors.innerHTML =
      d.rows
        .map(
          (c) =>
            '<div class="floor-block">' +
            message(c, c.id) +
            '<div class="reply-group" data-for="' +
            c.id +
            '"></div></div>',
        )
        .join("") +
      (d.total
        ? ""
        : '<p class="forum-empty-line">还没有讨论，来写下第一条观察吧。</p>') +
      paging(d);
    floors
      .querySelectorAll(":scope > .forum-pages [data-page]")
      .forEach((b) => (b.onclick = () => U.safe(() => load(+b.dataset.page))));
    await Promise.all(
      d.rows
        .filter((c) => c.reply_count > 0)
        .map((c) =>
          loadReplies(
            floors.querySelector('[data-for="' + c.id + '"]'),
            c.id,
            c.id === focusedRoot ? 1000000 : 1,
          ),
        ),
    );
  }
  host.onclick = (e) => {
    const reply = e.target.closest("[data-reply]"),
      remove = e.target.closest("[data-remove]");
    if (reply) {
      if (!U.who.id) return U.login();
      host
        .querySelectorAll("[data-inline]")
        .forEach((x) => { x.textContent = ""; });
      compose(
        reply.closest("article").querySelector("[data-inline]"),
        +reply.dataset.reply,
        +reply.dataset.root,
        reply.dataset.author,
      );
    }
    if (remove)
      U.removeRows("comment", [+remove.dataset.remove], U.refresh, "删除评论");
  };
  compose(host.querySelector("[data-composer]"));
  await load(1);
}
