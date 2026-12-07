import { renderTemplate } from "../../templates.js";
import * as U from "../../ui.js";
const h = U.html;
function paging(data) {
  const last = Math.ceil(data.total / data.size);
  return last <= 1
    ? ""
    : renderTemplate("community/paging-forum-pages", {
        page: data.page - 1,
        page2: data.page <= 1 ? "disabled" : "",
        page3: data.page,
        last,
        page4: data.page + 1,
        page5: data.page >= last ? "disabled" : "",
      });
}
export async function discussion(host, post) {
  const endpoint = "community/posts/" + post.id + "/comments";
  let page = 1,
    request = 0;
  host.innerHTML = renderTemplate("community/discussion");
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
    box.innerHTML = renderTemplate("community/compose-forum-comment-form", {
      replyTo: h(replyTo ? "回复 " + author : "发表评论"),
      replyTo2: replyTo ? 2 : 3,
      replyTo3: replyTo ? renderTemplate("community/compose") : "",
      replyTo4: replyTo ? "发表回复" : "发表评论",
    });
    const form = box.querySelector("form");
    if (replyTo) {
      form.elements.body.focus();
      form.querySelector("[data-cancel]").onclick = () => {
        box.textContent = "";
      };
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
    return renderTemplate("community/message-forum-comment", {
      root: root ? "floor" : "reply",
      id: row.id,
      gone: h(gone ? "该评论已移除" : row.author),
      root2: root
        ? renderTemplate("community/message-floor-number", {
            floor_no: Number(row.floor_no),
          })
        : "",
      created_at: h(U.date(row.created_at).slice(0, 16)),
      gone2: !gone
        ? renderTemplate("community/message-comment-tools", {
            reply_to_id:
              row.reply_to_id && row.reply_to_id !== rootId
                ? renderTemplate("community/message-mention", {
                    reply_author: h(row.reply_author || "已移除的评论"),
                  })
                : "",
            body: h(row.body),
            id: row.id,
            rootId,
            author: h(row.author),
            id2:
              U.who.id > 0 && U.who.id === row.author_id
                ? renderTemplate("community/message", { id: row.id })
                : "",
          })
        : "",
    });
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
        .map((c) =>
          renderTemplate("community/load-floor-block", {
            message: message(c, c.id),
            id: c.id,
          }),
        )
        .join("") +
      (d.total ? "" : renderTemplate("community/load-forum-empty-line")) +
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
      host.querySelectorAll("[data-inline]").forEach((x) => {
        x.textContent = "";
      });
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
