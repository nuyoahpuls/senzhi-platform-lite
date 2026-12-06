import { date, html, ref, url } from "../ui.js";
import { cards } from "../components/record-table.js";

const portal = { space: "portal" };

function sample(row) {
  const detail = url("item/" + row.id, portal);
  const file = "/api/file/" + Number(row.assetId);
  let media = "";
  if (row.assetId && row.category === "图像")
    media = '<a href="' + html(detail) + '" tabindex="-1" aria-hidden="true"><img loading="lazy" src="' +
      file + '" alt=""></a>';
  if (row.assetId && row.category === "音频")
    media = '<audio controls preload="none" aria-label="' + html(row.title) + '" src="' + file + '"></audio>';
  return '<article class="resource-sample">' + media + '<div><h2>' + ref(detail, row.title) +
    '</h2><small>' + html(row.category) +
    (row.speciesId ? ' · ' + ref(url("item/" + row.speciesId), row.speciesName || "物种档案") : '') +
    '</small></div></article>';
}

function reading(row) {
  const excerpt = (row.body || '').replace(/\s+/g, ' ').trim();
  const meta = [row.category, row.kind === "question" ? row.assigneeName : row.ownerName,
    date(row.updatedAt).slice(0, 10)].filter(Boolean);
  return '<article class="resource-entry"><h2>' + ref(url("item/" + row.id, portal), row.title) +
    '</h2>' + (excerpt ? '<p>' + html(excerpt.slice(0, 145)) + (excerpt.length > 145 ? '…' : '') + '</p>' : '') +
    '<small>' + html(meta.join(" · ")) + '</small></article>';
}

export function publicResources(parent, kind, result, onPage) {
  const media = kind === "sample";
  cards(parent, kind, result, media ? sample : reading, media ? "resource-samples" : "resource-reading",
    onPage, null, null, "没有符合条件的公开资料");
}
