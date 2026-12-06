import * as U from "../ui.js";
import { runtimeSummary } from "./model-options.js";
const h = U.html;
const percent = (value) => (100 * Number(value)).toFixed(1) + "%";

export function catalogNote(candidate) {
  if (!candidate.catalogNote) return "";
  const links = [];
  if (candidate.catalogReferenceId)
    links.push(
      U.ref(
        "#item/" + Number(candidate.catalogReferenceId),
        "核对" + candidate.name + "图鉴",
      ),
    );
  if (candidate.otherReferenceId)
    links.push(
      U.ref(
        "#item/" + Number(candidate.otherReferenceId),
        "核对" + candidate.otherReferenceName + "图鉴",
      ),
    );
  return (
    '<p class="candidate-note">' +
    h(candidate.catalogNote) +
    " " +
    links.join(" · ") +
    "</p>"
  );
}

export function specialistResult(meta) {
  if (meta.specialistError)
    return (
      '<p class="candidate-note">专项复核：' + h(meta.specialistError) + "</p>"
    );
  const second = meta.specialist;
  if (!second) return "";
  const taxon = second.referenceId
    ? U.ref(
        "#item/" + Number(second.referenceId),
        second.name + " · " + second.latin,
      )
    : h(second.raw);
  return (
    '<section class="specialist-result"><h4>图鉴专项复核</h4><p>' +
    taxon +
    "</p><p>" +
    h(second.note) +
    "</p><small>" +
    h(second.model) +
    " · " +
    h(runtimeSummary(second)) +
    "</small></section>"
  );
}

export function resultCard(row, samplePreview, audio) {
  if (!row)
    return (
      '<div class="result-wait">' +
      U.icon(audio ? "sound" : "camera") +
      "<h3>等待" +
      (audio ? "辨识" : "识别") +
      "</h3><p>选择样本或上传文件后开始识别。</p></div>"
    );
  const d = row.details || {},
    candidates = d.candidates || [],
    first = candidates[0],
    model = String(d.mode).includes("模型");
  if (row.state === "失败")
    return (
      '<h3>识别失败</h3><p>' +
      h(d.error) +
      '</p><button type="button" data-run>重新识别</button>'
    );
  const main =
    d.count != null
      ? String(d.correctedCount ?? d.count) + " 个目标"
      : d.individual || first?.name || row.speciesName || "待确定";
  return (
    '<div class="result-kicker"><span class="state-chip">' +
    h(d.mode) +
    "</span><span>" +
    (samplePreview ? "样本预览" : "任务 #" + h(row.id)) +
    '</span></div><div class="result-main"><div><h3>' +
    h(main) +
    "</h3><em>" +
    h(first?.latin || "") +
    "</em></div>" +
    (first || d.similarity != null
      ? '<div class="result-score"><strong>' +
        percent(d.similarity ?? first.score) +
        "</strong><small>" +
        (d.model ? "模型自评" : model ? "相似度" : "模拟分值") +
        "</small></div>"
      : "") +
    "</div>" +
    (candidates.length
      ? '<div class="candidate-list"><h4>候选物种</h4>' +
        candidates
          .map((candidate) => {
            const score = Math.min(
              100,
              Math.max(0, Number(candidate.score) * 100),
            );
            const cells =
              "<span>" +
              h(candidate.name) +
              '</span><span class="candidate-meter"><i style="width:' +
              score +
              '%"></i></span><span>' +
              percent(candidate.score) +
              "</span>";
            const row = candidate.id
              ? '<a href="#item/' + Number(candidate.id) + '">' + cells + "</a>"
              : '<div class="unlinked-candidate">' + cells + "</div>";
            return row + catalogNote(candidate);
          })
          .join("") +
        "</div>"
      : "") +
    (d.evidence
      ? '<p class="visual-evidence"><strong>画面依据</strong> ' +
        h(d.evidence) +
        "</p>"
      : "") +
    specialistResult(d) +
    '<dl class="result-source"><div><dt>结果来源</dt><dd>' +
    h(d.source) +
    "</dd></div>" +
    (d.model
      ? "<div><dt>运行信息</dt><dd>" + h(runtimeSummary(d)) + "</dd></div>"
      : "") +
    (!samplePreview
      ? "<div><dt>任务状态</dt><dd>" +
        h(row.state) +
        (d.finishedAt ? " · " + h(U.date(d.finishedAt)) : "") +
        "</dd></div>"
      : "") +
    "</dl>"
  );
}
