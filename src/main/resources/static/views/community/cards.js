import * as U from "../../ui.js";

import { photoCredit } from "./credit.js";

const h = U.html;
export const categories = ["观察笔记", "科普分享", "求鉴定"];
export const postLink = (id) => "#thread/" + Number(id);
export function authorLine(post) {
  return (
    '<div class="forum-by"><span class="forum-avatar" aria-hidden="true">' +
    h(Array.from(post.author || "匿")[0]) +
    "</span><strong>" +
    h(post.author) +
    '</strong><span class="forum-dot">·</span><time>' +
    h(U.date(post.published_at || post.created_at).slice(0, 16)) +
    "</time></div>"
  );
}
export function mediaGallery(post, full = false) {
  const files = post.media || [],
    photos = files.filter((f) => f.mime.startsWith("image/")),
    shown = full ? photos : photos.slice(0, 3);
  const gallery = shown
    .map((f, i) => {
      const link = full ? "/api/file/" + f.id : postLink(post.id);
      const caption = full ? photoCredit(f) : "";
      return (
        '<figure><a href="' +
        link +
        '" ' +
        (full ? 'target="_blank" rel="noopener"' : "") +
        '><img loading="' +
        (i === 0 ? "eager" : "lazy") +
        '" src="/api/file/' +
        Number(f.id) +
        '" alt="' +
        h(f.filename || post.title) +
        '">' +
        (!full && i === 2 && photos.length > 3
          ? '<span class="more-photos">+' + (photos.length - 3) + "</span>"
          : "") +
        "</a>" +
        caption +
        "</figure>"
      );
    })
    .join("");
  const audio = full
    ? files
        .filter((f) => !f.mime.startsWith("image/"))
        .map((f) =>
          f.mime.startsWith("audio/")
            ? '<label class="forum-audio">' +
              h(f.filename) +
              '<audio controls preload="none" src="/api/file/' +
              Number(f.id) +
              '"></audio></label>'
            : U.ref("/api/file/" + f.id, f.filename),
        )
        .join("")
    : "";
  return (
    (gallery
      ? '<div class="forum-gallery ' +
        (shown.length === 1 ? "single" : "multi") +
        '">' +
        gallery +
        "</div>"
      : "") + audio
  );
}

export function reactionBar(p, withLink = true) {
  if (p.state !== "已发布") return "";
  const toggle = (kind, active, count, icon, label) =>
    '<button type="button" data-reaction="' +
    kind +
    '" data-post="' +
    p.id +
    '" aria-pressed="' +
    Boolean(active) +
    '">' +
    U.icon(icon) +
    "<span>" +
    label +
    "</span> <b>" +
    U.nfmt(count) +
    "</b></button>";
  return (
    '<div class="forum-engage">' +
    toggle("like", p.liked, p.likes, "heart", "点赞") +
    toggle("bookmark", p.saved, p.bookmarks, "star", "收藏") +
    (withLink
      ? '<a href="' +
        postLink(p.id) +
        '?discussion=1">' +
        U.icon("chat") +
        "讨论 <b>" +
        U.nfmt(p.comments) +
        "</b></a>"
      : "<span>" +
        U.icon("chat") +
        "讨论 <b data-comments-total>" +
        U.nfmt(p.comments) +
        "</b></span>") +
    "</div>"
  );
}
export function postCard(p, lead = false) {
  const link = postLink(p.id);
  return (
    '<article class="forum-card ' +
    (lead ? "lead" : "") +
    '"><div class="forum-card-head">' +
    authorLine(p) +
    '<span class="forum-category">' +
    h(p.category) +
    '</span></div><div class="forum-story"><div class="forum-copy"><h2>' +
    U.ref(link, p.title) +
    "</h2><p>" +
    h(p.body) +
    "</p></div>" +
    mediaGallery(p) +
    "</div><footer>" +
    reactionBar(p) +
    (p.state !== "已发布" ? U.status(p.state) : "") +
    "</footer></article>"
  );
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
