import { renderTemplate } from "../templates.js";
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
  return renderTemplate("identify/catalog-note-candidate-note", {
    catalogNote: h(candidate.catalogNote),
    links: links.join(" · "),
  });
}

export function specialistResult(meta) {
  if (meta.specialistError)
    return renderTemplate("identify/specialist-result-candidate-note", {
      specialistError: h(meta.specialistError),
    });
  const second = meta.specialist;
  if (!second) return "";
  const taxon = second.referenceId
    ? U.ref(
        "#item/" + Number(second.referenceId),
        second.name + " · " + second.latin,
      )
    : h(second.raw);
  return renderTemplate("identify/specialist-result", {
    taxon,
    note: h(second.note),
    model: h(second.model),
    runtimeSummary: h(runtimeSummary(second)),
  });
}

export function resultCard(row, samplePreview, audio) {
  if (!row)
    return renderTemplate("identify/result-card-result-wait", {
      icon: U.icon(audio ? "sound" : "camera"),
      audio: audio ? "辨识" : "识别",
    });
  const d = row.details || {},
    candidates = d.candidates || [],
    first = candidates[0],
    model = String(d.mode).includes("模型");
  if (row.state === "失败")
    return renderTemplate("identify/result-card", { error: h(d.error) });
  const main =
    d.count != null
      ? String(d.correctedCount ?? d.count) + " 个目标"
      : d.individual || first?.name || row.speciesName || "待确定";
  return renderTemplate("identify/result-card-result-kicker", {
    mode: h(d.mode),
    samplePreview: samplePreview ? "样本预览" : "任务 #" + h(row.id),
    main: h(main),
    latin: h(first?.latin || ""),
    first:
      first || d.similarity != null
        ? renderTemplate("identify/result-card-result-score", {
            percent: percent(d.similarity ?? first.score),
            model: d.model ? "模型自评" : model ? "相似度" : "模拟分值",
          })
        : "",
    length: candidates.length
      ? renderTemplate("identify/result-card-candidate-list", {
          candidates: candidates
            .map((candidate) => {
              const score = Math.min(
                100,
                Math.max(0, Number(candidate.score) * 100),
              );
              const cells = renderTemplate(
                "identify/result-card-candidate-meter",
                {
                  name: h(candidate.name),
                  score,
                  percent: percent(candidate.score),
                },
              );
              const row = candidate.id
                ? renderTemplate("identify/result-card-2", {
                    id: Number(candidate.id),
                    cells,
                  })
                : renderTemplate("identify/result-card-unlinked-candidate", {
                    cells,
                  });
              return row + catalogNote(candidate);
            })
            .join(""),
        })
      : "",
    evidence: d.evidence
      ? renderTemplate("identify/result-card-visual-evidence", {
          evidence: h(d.evidence),
        })
      : "",
    specialistResult: specialistResult(d),
    source: h(d.source),
    model: d.model
      ? renderTemplate("identify/result-card-3", {
          runtimeSummary: h(runtimeSummary(d)),
        })
      : "",
    samplePreview2: !samplePreview
      ? renderTemplate("identify/result-card-4", {
          state: h(row.state),
          finishedAt: d.finishedAt ? " · " + h(U.date(d.finishedAt)) : "",
        })
      : "",
  });
}
