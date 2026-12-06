import { ext, html, ref } from "../ui.js";

const calls = {
  song: "鸣唱",
  call: "鸣叫",
  "flight call": "飞行叫声",
  "alarm call": "警戒叫声",
  "begging call": "乞食叫声",
  drumming: "啄击声",
  "display call": "求偶叫声",
};

export function birdRecordings(rows, name) {
  if (!rows?.length) return "";
  return (
    '<section class="section bird-recordings"><h2>野外鸟声 <small>' +
    rows.length +
    " 段</small></h2>" +
    rows
      .map((row) => {
        const kind = (row.behavior || "")
          .split(/,\s*/)
          .filter(Boolean)
          .map((b) => calls[b.toLowerCase()] || b)
          .join("、");
        const meta = [kind, row.country, row.recorded_on]
          .filter(Boolean)
          .join(" · ");
        const license = row.license_name || "";
        const credit = (row.credit || "").replace(" · " + license, "");
        return (
          "<article><header><strong>" +
          html(name) +
          "</strong> " +
          ref("#item/" + Number(row.sample_id), row.source_code) +
          "</header>" +
          (meta ? "<p>" + html(meta) + "</p>" : "") +
          '<audio controls preload="none" aria-label="' +
          html(name + " " + row.source_code) +
          '" src="/api/file/' +
          Number(row.asset_id) +
          '"></audio><small>' +
          html(credit) +
          " · " +
          ext(row.source_url, "原始录音") +
          " · " +
          ext(row.license_url, license) +
          (row.taxonomy_url && row.matched_latin
            ? " · " + ext(row.taxonomy_url, row.matched_latin)
            : "") +
          "</small></article>"
        );
      })
      .join("") +
    "</section>"
  );
}
