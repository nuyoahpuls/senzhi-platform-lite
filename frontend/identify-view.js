import { renderTemplate } from "./templates.js";
import * as U from "./ui.js";
import { resultCard } from "./views/recognition-result.js";
import { recognitionEngines } from "./views/model-options.js";
import { uploader } from "./upload.js";
import { recognitionTools, batchResults } from "./recognition.js";

const modes = [
  ["动物识别", "动物识别"],
  ["植物识别", "植物识别"],
  ["动物个体比对", "个体比对"],
  ["无人机目标计数", "无人机计数"],
];
const h = U.html;
const clock = (seconds) => {
  if (!Number.isFinite(seconds)) return "—";
  return (
    Math.floor(seconds / 60)
      .toString()
      .padStart(2, "0") +
    ":" +
    Math.floor(seconds % 60)
      .toString()
      .padStart(2, "0")
  );
};

function audioPreview(host, asset) {
  host.innerHTML = renderTemplate("identify/audio-preview-wave-stage");
  const player = host.querySelector("audio"),
    play = host.querySelector("[data-play]"),
    seek = host.querySelector("[data-seek]"),
    canvas = host.querySelector("canvas"),
    status = host.querySelector("[data-wave-status]");
  const url = "/api/file/" + Number(asset);
  let bars = [],
    progress = 0;
  function paint() {
    const drawing = canvas.getContext("2d");
    canvas.width = 900;
    canvas.height = 200;
    drawing.clearRect(0, 0, 900, 200);
    drawing.fillStyle = "#c4d9bd";
    drawing.fillRect(0, 99, 900, 1);
    bars.forEach((value, index) => {
      const height = Math.max(1, Math.sqrt(value) * 163);
      drawing.fillStyle =
        index / bars.length < progress ? "#215d47" : "#7d9f6b";
      drawing.fillRect(
        index * (900 / bars.length) + 2,
        (200 - height) / 2,
        Math.max(2, 900 / bars.length - 4),
        height,
      );
    });
  }
  player.onloadedmetadata = () => {
    host.querySelector("[data-duration]").textContent = clock(player.duration);
  };
  player.ontimeupdate = () => {
    progress = player.duration ? player.currentTime / player.duration : 0;
    seek.value = Math.round(progress * 1000);
    host.querySelector("[data-elapsed]").textContent = clock(
      player.currentTime,
    );
    paint();
  };
  player.onplay = () => {
    play.textContent = "Ⅱ 暂停";
    play.setAttribute("aria-label", "暂停声音");
  };
  player.onpause = () => {
    play.textContent = "▶ 播放";
    play.setAttribute("aria-label", "播放声音");
  };
  player.onerror = () => {
    status.textContent = "此音频无法播放，请重新选择文件。";
  };
  play.onclick = () =>
    U.safe(async () => {
      if (player.paused) await player.play();
      else player.pause();
    });
  seek.oninput = () => {
    if (Number.isFinite(player.duration))
      player.currentTime = (Number(seek.value) * player.duration) / 1000;
  };
  player.src = url;
  (async () => {
    const ctx = new AudioContext();
    try {
      const r = await fetch(url);
      if (!r.ok) throw Error("音频暂时不可读");
      const decoded = await ctx.decodeAudioData(await r.arrayBuffer());
      if (!canvas.isConnected) return;
      const pcm = decoded.getChannelData(0),
        step = Math.max(1, Math.floor(pcm.length / 90));
      for (let i = 0; i < 90; i++) {
        let squares = 0,
          n = 0;
        for (
          let j = i * step;
          j < Math.min(pcm.length, (i + 1) * step);
          j += Math.max(1, Math.floor(step / 512))
        ) {
          squares += pcm[j] * pcm[j];
          n++;
        }
        bars.push(Math.sqrt(squares / Math.max(1, n)));
      }
      const peak = Math.max(...bars, 0.00001);
      bars = bars.map((v) => v / peak);
      status.textContent = "";
      host.querySelector("[data-duration]").textContent = clock(
        decoded.duration,
      );
      paint();
    } finally {
      await ctx.close();
    }
  })().catch(() => {
    if (canvas.isConnected)
      status.textContent = "波形不可用，可以使用播放器试听。";
  });
}

function requestReview(row, experts) {
  const dialog = U.modal(
    "请专家复核",
    renderTemplate("identify/request-review-formgrid"),
  );
  const form = dialog.querySelector("form");
  U.fillForm(
    form,
    { date: new Date().toLocaleDateString("sv-SE"), quantity: 1 },
    { assigneeId: experts },
  );
  U.submit(form, async (v) => {
    const review = await U.api("identify/" + row.id + "/review", v);
    U.closeModal();
    U.go("item/" + review.id);
  });
}

export async function identify(type, q, mark) {
  const audio = type === "audio",
    signed = Boolean(U.who.id),
    mode = audio
      ? "声音辨识"
      : modes.some((x) => x[0] === q.category)
        ? q.category
        : "植物识别";
  const [choices, models, previewData] = await Promise.all([
    signed ? U.choices() : null,
    signed ? U.api("ai/models") : {},
    U.api("demo/identify?type=" + (audio ? "audio" : "image") + "&category=" +
      encodeURIComponent(mode)).catch(() => null),
  ]);
  if (mark !== U.epoch) return;
  const samples = (choices?.examples || []).filter(
    (s) => s.category === (audio ? "音频" : "图像"),
  );
  const initial = Number(q.assetId || previewData?.sample?.asset_id || 0);
  const title = audio ? "声音上传与辨识" : "图像识别与观察记录",
    route = "identify/" + (audio ? "audio" : "image");
  const options = samples
    .map((x) =>
      renderTemplate("identify/options", {
        asset_id: Number(x.asset_id),
        title: h(x.title),
        asset_id2: Number(x.asset_id),
      }),
    )
    .join("");
  U.setRoot(
    renderTemplate("identify/identify-service-page", {
      icon: U.icon(audio ? "sound" : "camera"),
      audio: audio ? "知音" : "识图",
      title,
      audio2: audio
        ? U.ref(
            U.url("atlas", { coverage: "audio" }),
            "浏览鸟声图鉴",
            "btn quiet",
          )
        : "",
      ref: U.ref(
        signed ? "#list/identify?mine=true" : U.url("login", { next: route }),
        signed ? "我的识别历史" : "登录并保存记录",
        "btn quiet",
      ),
      audio3: audio
        ? ""
        : renderTemplate("identify/identify-mode-tabs", {
            modes: modes
              .map((m) =>
                renderTemplate("identify/identify", {
                  url: h(U.url(route, { category: m[0] })),
                  mode: mode === m[0] ? 'aria-current="page"' : "",
                  m: h(m[1]),
                }),
              )
              .join(""),
          }),
      audio4: audio ? "音频素材" : "影像素材",
      signed: signed
        ? renderTemplate("identify/identify-sample-choice", { options })
        : "",
      signed2: signed
        ? renderTemplate("identify/identify-engine-choice", {
            recognitionEngines: recognitionEngines(mode, models),
          })
        : "",
      signed3: signed
        ? renderTemplate("identify/identify-2", {
            fileIcon: U.icon("file"),
            audio: audio ? "选择音频" : "重新上传",
          })
        : "",
      audio5: audio ? "开始辨识" : "开始识别",
      signed4: signed && audio ? renderTemplate("identify/identify-3") : "",
      audio6: audio ? "辨识结果" : "识别结果",
      signed5: signed
        ? renderTemplate("identify/identify-recognition-settings")
        : "",
    }),
  );
  const form = document.querySelector("#recognize"),
    preview = form.querySelector("#preview"),
    result = form.querySelector("#recognition-result"),
    actions = form.querySelector("#result-actions"),
    cap = form.querySelector("#media-caption"),
    engine = form.elements.engine,
    example = form.querySelector("#example");
  let active = 0,
    ids = [],
    names = new Map(),
    current = null,
    readonlyPreview = false,
    busy = false,
    up,
    generation = 0;
  function metadata(id) {
    return samples.find((s) => s.asset_id === id) ||
      (previewData?.sample?.asset_id === id ? previewData.sample : null);
  }
  function display(row, previewOnly = false) {
    current = row;
    readonlyPreview = previewOnly;
    result.innerHTML = resultCard(row, previewOnly, audio);
    actions.textContent = "";
    const target = row?.speciesId;
    if (target)
      actions.insertAdjacentHTML(
        "beforeend",
        U.ref("#item/" + Number(target), "物种档案", "btn"),
      );
    if (row?.state === "成功") {
      for (const [label, action] of [
        [audio ? "保存声音观察" : "保存观察", "save"],
        [audio ? "请专家复核" : "专家求证", "review"],
      ]) {
        actions.append(
          U.btn(
            label,
            async () => {
              if (!signed) {
                U.go("login", {
                  next:
                    U.route().path +
                    (audio ? "" : "?category=" + encodeURIComponent(mode)),
                });
                return;
              }
              const completed = readonlyPreview ? await run() : current;
              if (!completed || completed.state !== "成功") return;
              if (action === "save")
                U.go("new/observation", {
                  identifyId: completed.id,
                  title:
                    (completed.details.candidates?.[0]?.name || mode) + "观察",
                });
              else requestReview(completed, choices.experts);
            },
            action === "save" ? "primary" : "",
          ),
        );
      }
    }
    if (row?.id)
      actions.insertAdjacentHTML(
        "beforeend",
        U.ref(
          U.url("item/" + row.id, { space: "portal" }),
          row.details.count != null ? "查看记录与校正计数" : "任务详情",
          "result-link",
        ),
      );
    const retry = result.querySelector("[data-run]");
    if (retry) retry.onclick = () => U.safe(run);
    const overlay = preview.querySelector(".count-overlay");
    if (overlay)
      overlay.innerHTML = (row?.details?.boxes || [])
        .map((box, i) =>
          renderTemplate("identify/display", {
            box: box[0] * 100,
            box2: box[1] * 100,
            box3: box[2] * 100,
            box4: box[3] * 100,
            i: String(i + 1),
          }),
        )
        .join("");
  }
  function material(list, fileNames) {
    generation++;
    ids = list;
    names = fileNames || new Map();
    active = ids[ids.length - 1] || 0;
    const info = metadata(active),
      filename = names.get(active) || info?.filename || "";
    form.querySelector("#media-type").textContent = active
      ? info?.mime?.split("/")[1]?.toUpperCase() || (audio ? "音频" : "影像")
      : "";
    if (!active)
      preview.innerHTML = renderTemplate("identify/material-empty-media", {
        icon: U.icon(audio ? "sound" : "camera"),
        h: h("选择馆藏样本或上传自己的文件"),
      });
    else if (audio) audioPreview(preview, active);
    else
      preview.innerHTML = renderTemplate("identify/material-specimen-stage", {
        title: h(info?.title || filename || "待识别影像"),
        active,
      });
    cap.innerHTML = active
      ? renderTemplate("identify/material-media-name", {
          title: h(info?.title || filename || "已选文件"),
          filename: h(info?.filename || filename || "附件 #" + active),
          bytes: info?.bytes
            ? " · " + (info.bytes / 1024).toFixed(0) + " KB"
            : "",
          credit: info?.credit
            ? renderTemplate("identify/material-media-credit", {
                credit: U.html(info.credit),
                ext: U.ext(info.source_url, "素材出处"),
              })
            : "",
        })
      : "";
    if (example) example.value = info ? String(active) : "";
    const showPreview = previewData?.sample?.asset_id === active && (!signed || engine?.value === "demo");
    display(showPreview ? previewData.result : null, showPreview);
  }
  async function run() {
    if (!signed) {
      if (!previewData?.result) throw Error("暂无可预览的馆藏样本");
      display(previewData.result, true);
      return previewData.result;
    }
    if (busy) return null;
    const files = up.get();
    if (!files.length) throw Error("请选择馆藏样本或上传文件");
    busy = true;
    const revision = generation,
      rows = [],
      submit = form.querySelector("[type=submit]"),
      label = submit.textContent;
    submit.disabled = true;
    submit.textContent = audio ? "正在辨识…" : "正在识别…";
    try {
      for (const assetId of files) {
        rows.push(
          await U.api("create/identify", {
            category: mode,
            engine: engine.value,
            testFailure: engine.value === "demo" && form.elements.testFailure.checked,
            assetId,
          }),
        );
      }
    } finally {
      if (form.isConnected && revision === generation && rows.length) {
        display(rows[rows.length - 1]);
        if (files.length > 1) batchResults(form, rows);
      }
      busy = false;
      submit.disabled = false;
      submit.textContent = label;
    }
    return rows[rows.length - 1];
  }
  if (signed) {
    up = uploader(form.querySelector("#upload"), {
      compact: true,
      multiple: true,
      onFiles: material,
      accept: audio ? "audio/wav,audio/mpeg" : "image/jpeg,image/png",
    });
    up.set(initial, metadata(initial)?.filename);
    example.onchange = () =>
      up.set(example.value, metadata(+example.value)?.filename);
    form.querySelector("[data-pick]").onclick = up.choose;
    function configureEngine() {
      form.elements.testFailure.closest("label").hidden = engine.value !== "demo";
      form.elements.testFailure.checked = false;
      material(ids, names);
    }
    engine.onchange = configureEngine;
    configureEngine();
    recognitionTools(form, audio, up);
  } else material(initial ? [initial] : []);
  U.submit(form, run);
}
