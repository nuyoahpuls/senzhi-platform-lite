import * as U from "./ui.js";
import { showList } from "./browse.js";
export async function individuals(mark) {
  if (!U.who.id) return U.login();
  await showList("individual", { mine: true }, mark);
  if (mark !== U.epoch) return;
  document
    .querySelector(".pagehead")
    ?.insertAdjacentHTML(
      "afterend",
      '<div class="actions">' +
        U.ref("#new/individual", "登记个体与照片", "primary") +
        "</div>",
    );
}
export function batchResults(form, rows) {
  let out = form.querySelector("[data-batch]");
  if (!out) {
    out = document.createElement("section");
    out.dataset.batch = "";
    form.append(out);
  }
  out.innerHTML =
    "<h2>批量识别结果</h2>" +
    rows
      .map(
        (r) =>
          '<div class="line">' +
          U.item(r.id, "#" + r.id + " " + r.category) +
          " · " +
          U.html(r.state) +
          "</div>",
      )
      .join("");
}
async function spectrogram(url, node) {
  const audio = new AudioContext();
  try {
    const decoded = await audio.decodeAudioData(
      await (await fetch(url)).arrayBuffer(),
    );
    const pcm = decoded.getChannelData(0),
      duration = Math.min(decoded.duration, 30),
      rate = decoded.sampleRate,
      canvas = document.createElement("canvas");
    canvas.width = 360;
    canvas.height = 80;
    const ctx = canvas.getContext("2d");
    const pixels = ctx.createImageData(360, 80);
    const cos = [],
      sin = [];
    for (let k = 0; k < 80; k++) {
      let c = [],
        s = [];
      for (let n = 0; n < 256; n++) {
        let w = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / 255);
        c.push(w * Math.cos((2 * Math.PI * n * (k + 1)) / 256));
        s.push(w * Math.sin((2 * Math.PI * n * (k + 1)) / 256));
      }
      cos.push(c);
      sin.push(s);
    }
    for (let x = 0; x < 360; x++) {
      let start = Math.floor((x / 360) * duration * rate);
      for (let k = 0; k < 80; k++) {
        let re = 0,
          im = 0;
        for (let n = 0; n < 256; n++) {
          const v = pcm[start + n] || 0;
          re += v * cos[k][n];
          im += v * sin[k][n];
        }
        const v = Math.max(
          0,
          Math.min(
            1,
            (20 * Math.log10((Math.hypot(re, im) + 1e-7) / 128) + 85) / 85,
          ),
        );
        const i = ((79 - k) * 360 + x) * 4;
        pixels.data.set([16 + 165 * v, 49 + 172 * v, 55 + 72 * v, 255], i);
      }
    }
    ctx.putImageData(pixels, 0, 0);
    canvas.style.width = "100%";
    canvas.setAttribute("aria-label", "实测短时傅里叶声谱");
    node.textContent = "";
    node.append(
      canvas,
      document.createTextNode(
        "实测声谱 · 0–" +
          duration.toFixed(1) +
          " 秒 · 0–" +
          Math.round((rate * 80) / 256) +
          " Hz · 256 点 Hann 窗",
      ),
    );
  } finally {
    await audio.close();
  }
}
function wav(samples, rate) {
  let data = new ArrayBuffer(44 + 2 * samples.length),
    dv = new DataView(data);
  const str = (at, s) => {
    for (let i = 0; i < s.length; i++) dv.setUint8(at + i, s.charCodeAt(i));
  };
  str(0, "RIFF");
  dv.setUint32(4, data.byteLength - 8, true);
  str(8, "WAVEfmt ");
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true);
  dv.setUint32(28, rate * 2, true);
  dv.setUint16(32, 2, true);
  dv.setUint16(34, 16, true);
  str(36, "data");
  dv.setUint32(40, 2 * samples.length, true);
  samples.forEach((v, i) =>
    dv.setInt16(44 + 2 * i, Math.max(-1, Math.min(1, v)) * 32767, true),
  );
  return new File([data], "现场录音.wav", { type: "audio/wav" });
}
export function recognitionTools(form, audio, up) {
  const panel = document.createElement("section");
  panel.className = "section";
  form.querySelector("[data-comparison]").append(panel);
  panel.innerHTML =
    '<div class="filters"><label>第一次识别<select data-left></select></label><label>第二次识别<select data-right></select></label><button data-compare>对比</button></div><div data-diff aria-live="polite"></div>';
  U.api("list/identify?mine=true&size=100")
    .then((d) => {
      const opts = d.rows
        .map(
          (r) =>
            '<option value="' +
            r.id +
            '">#' +
            r.id +
            " " +
            U.html(r.title) +
            " · " +
            U.html(r.state) +
            "</option>",
        )
        .join("");
      const l = panel.querySelector("[data-left]"),
        r = panel.querySelector("[data-right]");
      l.innerHTML = r.innerHTML = opts;
      if (r.options.length > 1) r.selectedIndex = 1;
      panel.querySelector("[data-compare]").onclick = () =>
        U.safe(async () => {
          if (!l.value || l.value === r.value)
            throw Error("请选择两条不同记录");
          const rows = await Promise.all(
            [l.value, r.value].map((id) => U.api("item/" + id)),
          );
          panel.querySelector("[data-diff]").innerHTML = rows
            .map(
              ({ row: x }) =>
                '<div class="line">' +
                U.item(x.id, x.title) +
                " · " +
                U.html(x.details.mode) +
                " · " +
                U.html(x.state) +
                " · " +
                U.html(
                  (x.details.candidates || [])
                    .map((c) => c.name + " " + c.score)
                    .join(" / ") ||
                    x.details.individual ||
                    x.details.error ||
                    "",
                ) +
                " · " +
                U.html(x.details.correctedCount ?? x.details.count ?? "") +
                "</div>",
            )
            .join("");
        });
    })
    .catch((e) => U.toast(e.message, true));
  if (!audio) {
    panel.insertAdjacentHTML(
      "beforeend",
      '<div class="actions">' +
        U.ref("#individuals", "维护个体样本库", "btn") +
        "</div>",
    );
    return;
  }
  const audioTools = document.createElement("div");
  audioTools.className = "maptools";
  form.querySelector("[data-audio-tools]").append(audioTools);
  const out = document.createElement("div");
  audioTools.after(out);
  audioTools.append(
    U.btn("分析声谱", async () => {
      const id = up.get()[0];
      if (!id) throw Error("请先选择或上传音频");
      await spectrogram("/api/file/" + id, out);
    }),
  );
  let recorder, stream;
  const mic = U.btn("开始录音", async () => {
    if (recorder?.state === "recording") {
      recorder.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia)
      throw Error("浏览器录音需要 HTTPS 或 localhost。也可上传设备录音。");
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    try {
      recorder = new MediaRecorder(stream);
    } catch (e) {
      stream.getTracks().forEach((t) => t.stop());
      throw e;
    }
    const chunks = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const limit = setTimeout(() => {
      if (recorder.state === "recording") recorder.stop();
    }, 60000);
    recorder.onstop = async () => {
      clearTimeout(limit);
      stream.getTracks().forEach((t) => t.stop());
      mic.textContent = "开始录音";
      if (!mic.isConnected) return;
      await U.safe(async () => {
        const ctx = new AudioContext();
        try {
          const raw = await ctx.decodeAudioData(
            await new Blob(chunks).arrayBuffer(),
          );
          await up.upload(wav(raw.getChannelData(0), raw.sampleRate));
        } finally {
          await ctx.close();
        }
      });
    };
    recorder.start();
    mic.textContent = "结束并上传录音";
    window.addEventListener(
      "hashchange",
      () => {
        if (recorder?.state === "recording") recorder.stop();
      },
      { once: true },
    );
  });
  audioTools.append(mic);
}
export function countEditor(row, host) {
  if (
    row.category !== "无人机目标计数" ||
    row.state !== "成功" ||
    (!U.role("SUPER") && U.who.id !== row.ownerId)
  )
    return;
  host.append(
    U.btn("人工校正计数", () => {
      let boxes = (row.details.correctedBoxes || row.details.boxes || []).map(
          (b) => b.slice(),
        ),
        corner = null;
      const dlg = U.modal(
        "人工校正计数",
        '<p>在照片上依次点选矩形的两个对角。可以撤销或清空后重新标注。</p><div class="count-photo"><img alt="待校正原图" src="/api/file/' +
          row.assetId +
          '"><div data-boxes></div></div><output></output><div class="actions"><button data-undo>撤销一框</button><button data-clear>清空</button></div><label>校正依据<input data-reason maxlength="500"></label><button data-save>保存校正</button>',
      );
      const el = document.querySelector("#modal"),
        photo = el.querySelector(".count-photo"),
        draw = () => {
          el.querySelector("output").textContent =
            "原始 " +
            row.details.count +
            " 个 · 人工 " +
            boxes.length +
            " 个" +
            (corner ? " · 请选择第二角" : "");
          el.querySelector("[data-boxes]").innerHTML = boxes
            .map(
              (b) =>
                '<span class="bbox" style="left:' +
                b[0] * 100 +
                "%;top:" +
                b[1] * 100 +
                "%;width:" +
                b[2] * 100 +
                "%;height:" +
                b[3] * 100 +
                '%"></span>',
            )
            .join("");
        };
      draw();
      photo.onclick = (e) => {
        const r = photo.getBoundingClientRect(),
          p = [
            (e.clientX - r.left) / r.width,
            (e.clientY - r.top) / r.height,
          ].map((x) => Math.min(1, Math.max(0, x)));
        if (!corner) corner = p;
        else {
          const w = Math.abs(p[0] - corner[0]),
            h = Math.abs(p[1] - corner[1]);
          if (w > 0.002 && h > 0.002)
            boxes.push([
              Math.min(p[0], corner[0]),
              Math.min(p[1], corner[1]),
              w,
              h,
            ]);
          corner = null;
        }
        draw();
      };
      el.querySelector("[data-undo]").onclick = () => {
        if (corner) corner = null;
        else boxes.pop();
        draw();
      };
      el.querySelector("[data-clear]").onclick = () => {
        boxes = [];
        corner = null;
        draw();
      };
      el.querySelector("[data-save]").onclick = () =>
        U.safe(async () => {
          await U.api("action/" + row.id + "/correct", {
            boxes,
            reason: el.querySelector("[data-reason]").value,
            version: row.version,
          });
          U.closeModal();
          U.refresh();
        });
    }),
  );
}
