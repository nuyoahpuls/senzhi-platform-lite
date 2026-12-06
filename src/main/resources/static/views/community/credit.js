import { ext, html } from "../../ui.js";

export function photoCredit(file) {
  const raw = (file.credit || "").trim();
  const source = file.source_url ? ext(file.source_url, "原始素材") : "";
  if (!raw && !source) return "";
  const parsed = raw.match(/^(?:\(c\)|©)\s*(.+?),\s*some rights reserved\s*\((CC [^()]+)\)(?:,\s*uploaded by (.+?))?\.?$/i);
  let credit = html(raw);
  let original = "";
  if (parsed) {
    const [, creator, license, uploader] = parsed;
    credit = "摄影 " + html(creator) + " · " + html(license);
    if (uploader && uploader !== creator) credit += " · 上传者 " + html(uploader);
    original = "<details><summary>原始署名</summary>" + html(raw) + "</details>";
  }
  return '<figcaption class="thread-credit">' +
    [credit, source].filter(Boolean).join(" · ") + original + "</figcaption>";
}
