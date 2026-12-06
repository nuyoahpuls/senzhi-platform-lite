import * as U from "../../ui.js";
import {
  authorLine,
  mediaGallery,
  reactionBar,
  bindReactions,
} from "./cards.js";
import { discussion } from "./discussion.js";
export async function thread(id, q, mark) {
  const p = await U.api("community/posts/" + id);
  if (mark !== U.epoch) return;
  const published = p.state === "已发布";
  const own = U.who.id > 0 && p.owner_id === U.who.id;
  U.setRoot(
    '<div class="forum forum-thread"><nav class="forum-crumb">' +
      U.ref("#community", "观察社区") +
      " <span>/</span> " +
      U.html(p.category) +
      '</nav><article class="thread-paper"><header>' +
      authorLine(p) +
      '<div class="thread-title"><h1>' +
      U.html(p.title) +
      '</h1><span class="forum-category">' +
      U.html(p.category) +
      "</span></div>" +
      (published ? "" : '<div class="thread-meta">' + U.status(p.state) + "</div>") +
      (p.reviewNote
        ? '<p class="notice">' + U.html(p.reviewNote) + "</p>"
        : "") +
      '</header><div class="thread-text">' +
      U.html(p.body) +
      "</div>" +
      mediaGallery(p, true) +
      (p.observationId
        ? "<p>" + U.item(p.observationId, "查看关联观察") + "</p>"
        : "") +
      "<footer>" +
      reactionBar(p, false) +
      '<div class="thread-links">' +
      (published
        ? '<button type="button" data-share>复制链接</button><button type="button" data-report>举报</button>'
        : "") +
      (own && p.canEdit ? U.ref("#edit/" + id, "编辑帖子") : "") +
      (own && p.canRemove
        ? '<button type="button" data-remove-post>删除我的帖子</button>'
        : "") +
      (U.role("ADMIN", "SUPER")
        ? U.ref("#item/" + id + "?space=work", "审核记录")
        : "") +
      "</div></footer></article>" +
      (published
        ? '<section class="thread-paper" id="discussion"></section>'
        : "") +
      "</div>",
  );
  const host = document.querySelector(".forum-thread");
  bindReactions(host);
  const report = host.querySelector("[data-report]");
  if (report)
    report.onclick = () => {
      if (!U.who.id) return U.login();
      U.dialogForm(
        "举报此帖",
        [["body", "举报原因", "textarea", [], true]],
        (v) => U.api("create/report", { parentId: id, body: v.body }),
      );
    };
  const share = host.querySelector("[data-share]");
  if (share)
    share.onclick = () =>
      U.safe(async () => {
        const link = new URL("/community/posts/" + id, location.origin).href;
        try {
          await navigator.clipboard.writeText(link);
          U.toast("帖子链接已复制");
        } catch {
          const dlg = U.modal(
            "分享帖子",
            '<label>帖子链接<input readonly value="' +
              U.html(link) +
              '"></label>',
          );
          dlg.querySelector("input").select();
        }
      });
  const remove = host.querySelector("[data-remove-post]");
  if (remove)
    remove.onclick = () =>
      U.removeRows("post", [id], () => U.go("community", { scope: "mine" }), "删除帖子");
  if (published) {
    const box = host.querySelector("#discussion");
    await discussion(box, p);
    if (q.discussion && host.isConnected)
      box.scrollIntoView({ block: "start" });
  }
}
