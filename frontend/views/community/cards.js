import { renderTemplate } from "../../templates.js";
import * as U from "../../ui.js";

import { photoCredit } from "./credit.js";

const h = U.html;
export const categories = ["观察笔记", "科普分享", "求鉴定"];
export const postLink = (id) => "#thread/" + Number(id);
export function authorLine(post) {
  return renderTemplate("community/author-line-forum-by", {
    from: h(Array.from(post.author || "匿")[0]),
    author: h(post.author),
    published_at: h(U.date(post.published_at || post.created_at).slice(0, 16)),
  });
}
export function mediaGallery(post, full = false) {
  const files = post.media || [],
    photos = files.filter((f) => f.mime.startsWith("image/")),
    shown = full ? photos : photos.slice(0, 3);
  const gallery = shown
    .map((f, i) => {
      const link = full ? "/api/file/" + f.id : postLink(post.id);
      const caption = full ? photoCredit(f) : "";
      return renderTemplate("community/gallery", {
        link,
        full: full ? 'target="_blank" rel="noopener"' : "",
        i: i === 0 ? "eager" : "lazy",
        id: Number(f.id),
        filename: h(f.filename || post.title),
        full2:
          !full && i === 2 && photos.length > 3
            ? renderTemplate("community/gallery-more-photos", {
                length: photos.length - 3,
              })
            : "",
        caption,
      });
    })
    .join("");
  const audio = full
    ? files
        .filter((f) => !f.mime.startsWith("image/"))
        .map((f) =>
          f.mime.startsWith("audio/")
            ? renderTemplate("community/audio-forum-audio", {
                filename: h(f.filename),
                id: Number(f.id),
              })
            : U.ref("/api/file/" + f.id, f.filename),
        )
        .join("")
    : "";
  return (
    (gallery
      ? renderTemplate("community/media-gallery-forum-gallery", {
          length: shown.length === 1 ? "single" : "multi",
          gallery,
        })
      : "") + audio
  );
}

export function reactionBar(p, withLink = true) {
  if (p.state !== "已发布") return "";
  const toggle = (kind, active, count, icon, label) =>
    renderTemplate("community/toggle", {
      kind,
      id: p.id,
      Boolean: Boolean(active),
      icon: U.icon(icon),
      label,
      count: U.nfmt(count),
    });
  return renderTemplate("community/reaction-bar-forum-engage", {
    toggle: toggle("like", p.liked, p.likes, "heart", "点赞"),
    toggle2: toggle("bookmark", p.saved, p.bookmarks, "star", "收藏"),
    withLink: withLink
      ? renderTemplate("community/reaction-bar", {
          postLink: postLink(p.id),
          chatIcon: U.icon("chat"),
          comments: U.nfmt(p.comments),
        })
      : renderTemplate("community/reaction-bar-2", {
          chatIcon: U.icon("chat"),
          comments: U.nfmt(p.comments),
        }),
  });
}
export function postCard(p, lead = false) {
  const link = postLink(p.id);
  return renderTemplate("community/post-card-forum-card", {
    lead: lead ? "lead" : "",
    authorLine: authorLine(p),
    category: h(p.category),
    ref: U.ref(link, p.title),
    body: h(p.body),
    mediaGallery: mediaGallery(p),
    reactionBar: reactionBar(p),
    state: p.state !== "已发布" ? U.status(p.state) : "",
  });
}
export function bindReactions(host, after) {
  host.addEventListener("click", (e) => {
    const button = e.target.closest("[data-reaction]");
    if (!button || !host.contains(button)) return;
    if (!U.who.id) {
      U.login();
      return;
    }
    U.safe(async () => {
      button.disabled = true;
      try {
        const kind = button.dataset.reaction,
          id = button.dataset.post,
          active = button.getAttribute("aria-pressed") !== "true";
        const answer = await U.api(
          "community/posts/" + id + "/reactions/" + kind,
          { active },
        );
        button.setAttribute("aria-pressed", String(answer.active));
        button.querySelector("b").textContent = U.nfmt(answer.count);
        if (after) after(kind, answer.active);
      } finally {
        button.disabled = false;
      }
    });
  });
}
