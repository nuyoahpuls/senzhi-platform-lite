import { renderTemplate } from "../../templates.js";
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
    renderTemplate("community/thread-forum", {
      ref: U.ref("#community", "观察社区"),
      category: U.html(p.category),
      authorLine: authorLine(p),
      title: U.html(p.title),
      category2: U.html(p.category),
      published: published
        ? ""
        : renderTemplate("community/thread-thread-meta", {
            state: U.status(p.state),
          }),
      reviewNote: p.reviewNote
        ? renderTemplate("community/thread-notice", {
            reviewNote: U.html(p.reviewNote),
          })
        : "",
      body: U.html(p.body),
      mediaGallery: mediaGallery(p, true),
      observationId: p.observationId
        ? renderTemplate("community/thread", {
            item: U.item(p.observationId, "查看关联观察"),
          })
        : "",
      reactionBar: reactionBar(p, false),
      published2: published ? renderTemplate("community/thread-2") : "",
      own: own && p.canEdit ? U.ref("#edit/" + id, "编辑帖子") : "",
      own2: own && p.canRemove ? renderTemplate("community/thread-3") : "",
      role: U.role("ADMIN", "SUPER")
        ? U.ref("#item/" + id + "?space=work", "审核记录")
        : "",
      published3: published
        ? renderTemplate("community/thread-thread-paper")
        : "",
    }),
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
            renderTemplate("community/thread-4", { link: U.html(link) }),
          );
          dlg.querySelector("input").select();
        }
      });
  const remove = host.querySelector("[data-remove-post]");
  if (remove)
    remove.onclick = () =>
      U.removeRows(
        "post",
        [id],
        () => U.go("community", { scope: "mine" }),
        "删除帖子",
      );
  if (published) {
    const box = host.querySelector("#discussion");
    await discussion(box, p);
    if (q.discussion && host.isConnected)
      box.scrollIntoView({ block: "start" });
  }
}
