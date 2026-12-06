import * as U from "./ui.js";
import { modelLabel, runtimeSummary } from "./views/model-options.js";
import { citations, reasoningTools } from "./views/chat-provenance.js";
import { uploader } from "./upload.js";

const h = U.html;
function message(row) {
  const user = row.category === "用户",
    meta = row.details || {};
  return (
    '<article class="chat-message ' +
    (user ? "from-user" : "from-desk") +
    '"><div class="message-by">' +
    (user ? "我" : U.icon("leaf") + " 知道") +
    "<time>" +
    h(U.date(row.createdAt)) +
    '</time></div><div class="chat-bubble">' +
    h(row.body) +
    (row.assetId
      ? '<img alt="随问题提交的照片" src="/api/file/' +
        Number(row.assetId) +
        '">'
      : "") +
    "</div>" +
    (user
      ? ""
      : '<div class="answer-evidence"><span>' +
        h(meta.mode) +
        (meta.model ? " · " + h(runtimeSummary(meta)) : "") +
        "</span>" +
        citations(meta) +
        (row.id
          ? U.ref(
              U.url("new/question", {
                messageId: row.id,
                title: meta.question,
              }),
              "继续请教专家 →",
            )
          : "") +
        "</div>" +
        reasoningTools(meta)) +
    "</article>"
  );
}

export async function chat(q, mark) {
  const signed = Boolean(U.who.id),
    sid = Number(q.session) || 0;
  const [guides, thread, initialHistory, models] = await Promise.all([
    U.api(
      "list/article?category=" +
        encodeURIComponent("问答指南") +
        "&size=24&publicOnly=true",
    ),
    signed && sid ? U.api("item/" + sid) : null,
    signed ? U.api("chat/history") : null,
    signed ? U.api("ai/models") : null,
  ]);
  if (mark !== U.epoch) return;
  if (
    thread &&
    (thread.row.kind !== "session" || thread.row.ownerId !== U.who.id)
  )
    throw Error("仅可打开自己的问答会话");
  const prompts = guides.rows.slice(0, 4);
  const defaultMode = signed
    ? sessionStorage.getItem("senzhi-chat-engine") || (models.textAvailable ? "model" : "retrieve")
    : "demo";
  const rememberedRetrieve =
    sessionStorage.getItem("senzhi-chat-retrieve") !== "off";
  U.setRoot(
    '<div class="chat-studio"><aside class="chat-history" aria-label="我的对话"><div class="history-top"><button type="button" data-new class="primary">＋ 新建对话</button><button type="button" class="history-close" aria-label="关闭会话列表">×</button></div>' +
      (signed
        ? '<label class="history-search">' +
          U.icon("search") +
          '<input type="search" maxlength="200" aria-label="搜索对话名称" placeholder="搜索对话名称"></label>'
        : "") +
      '<div class="history-title"><h2>最近对话</h2><span data-total></span></div><div class="history-list" data-history></div><div class="history-pages" data-history-pages></div>' +
      (signed
        ? U.ref("#list/session?mine=true", "管理全部会话 →", "history-manage")
        : U.ref("#login?next=chat", "登录查看历史对话 →", "history-manage")) +
      "</aside>" +
      '<section class="chat-main"><header class="chat-toolbar"><div><button type="button" class="history-toggle" aria-expanded="false">☰ 会话</button><h1>知道 · 自然问答</h1></div>' +
      '<label>模型 <select data-engine aria-label="问答模型">' +
      (signed
        ? '<option value="model">生成模型 · ' +
          h(modelLabel(models.text)) +
          (models.textAvailable ? "" : "（未就绪）") +
          '</option><option value="retrieve">仅检索图鉴与指南</option>'
        : '<option value="demo">公开指南</option>') +
      "</select></label></header>" +
      '<div class="chat-stream" aria-label="对话内容"><div class="chat-log" role="log"></div></div>' +
      '<form id="chat-composer"><div class="chat-input-box"><div data-photo hidden><label>照片类别 <select name="imageGroup"><option value="auto">自动判断</option><option>动物</option><option>植物</option></select></label><div id="chatphoto"></div></div><textarea name="question" rows="2" maxlength="2200" aria-label="你的问题" placeholder="描述你观察到的物种、特征，或询问野外记录方法…"></textarea>' +
      '<div class="composer-tools"><div><label class="retrieval-switch"><input type="checkbox" data-retrieval><span></span>调用知识检索</label>' +
      (signed
        ? '<button type="button" class="attach-photo" aria-label="附加观察照片">' +
          U.icon("camera") +
          "<span>附图</span></button>"
        : "") +
      '</div><div><small class="key-hint">Enter 发送 · Shift + Enter 换行</small><button type="submit" class="send-message primary" aria-label="发送问题">↑</button></div></div></div><p class="chat-status" role="status"></p></form></section></div>',
  );
  const studio = document.querySelector(".chat-studio"),
    log = studio.querySelector(".chat-log"),
    stream = studio.querySelector(".chat-stream"),
    form = studio.querySelector("#chat-composer"),
    input = form.elements.question,
    send = form.querySelector("[type=submit]"),
    status = form.querySelector(".chat-status"),
    model = studio.querySelector("[data-engine]"),
    retrieve = form.querySelector("[data-retrieval]");
  const mast = document.querySelector("#mast"),
    mobile = document.querySelector("#mobilelinks");
  function fitStudio() {
    const offset =
      mast.offsetHeight +
      (getComputedStyle(mobile).display === "none" ? 0 : mobile.offsetHeight);
    studio.style.setProperty("--chat-offset", offset + "px");
  }
  fitStudio();
  if (window.ResizeObserver) {
    const sizing = new ResizeObserver(() => {
      if (!studio.isConnected) sizing.disconnect();
      else fitStudio();
    });
    [mast, mobile, studio].forEach((el) => sizing.observe(el));
  }
  let historyRequest = 0,
    timer = 0,
    sending = false,
    composing = false;
  function drawer(open) {
    studio.classList.toggle("show-history", open);
    studio
      .querySelector(".history-toggle")
      .setAttribute("aria-expanded", String(open));
  }
  studio.querySelector(".history-toggle").onclick = () =>
    drawer(!studio.classList.contains("show-history"));
  studio.querySelector(".history-close").onclick = () => drawer(false);
  function history(data) {
    const host = studio.querySelector("[data-history]"),
      pager = studio.querySelector("[data-history-pages]");
    studio.querySelector("[data-total]").textContent = data ? data.total : "";
    if (!data) {
      host.innerHTML = "<p>登录后查看问答记录。</p>";
      return;
    }
    host.innerHTML =
      data.rows
        .map(
          (r) =>
            '<a class="history-row' +
            (Number(r.id) === sid ? " selected" : "") +
            '" href="' +
            h(U.url("chat", { session: r.id })) +
            '"><strong>' +
            h(r.title) +
            "</strong><small>" +
            h(U.date(r.last_at).slice(0, 10)) +
            " · " +
            h(r.messages) +
            " 条消息</small></a>",
        )
        .join("") ||
      "<p>" +
        (studio.querySelector(".history-search input")?.value
          ? "没有匹配的会话。"
          : "还没有对话。发送第一个问题后会保存在这里。") +
        "</p>";
    pager.textContent = "";
    if (data.total > 20) {
      const total = Math.ceil(data.total / 20);
      const prev = U.btn("上一页", () => loadHistory(data.page - 1)),
        next = U.btn("下一页", () => loadHistory(data.page + 1));
      prev.disabled = data.page <= 1;
      next.disabled = data.page >= total;
      pager.append(
        prev,
        document.createTextNode(data.page + " / " + total),
        next,
      );
    }
  }
  async function loadHistory(page = 1) {
    const generation = ++historyRequest,
      term = studio.querySelector(".history-search input").value.trim();
    const data = await U.api(
      "chat/history?" + new URLSearchParams({ q: term, page }),
    );
    if (generation === historyRequest && studio.isConnected) history(data);
  }
  history(initialHistory);
  if (signed)
    studio.querySelector(".history-search input").oninput = () => {
      historyRequest++;
      clearTimeout(timer);
      timer = setTimeout(() => U.safe(() => loadHistory()), 180);
    };
  model.value = defaultMode;
  function controls() {
    const category = form.elements.imageGroup;
    const photoEngine = form.querySelector("[data-photo-engine]");
    if (photoEngine)
      photoEngine.textContent =
        model.value === "model"
          ? "图文问答 · " +
            modelLabel(models.vision) +
            (models.visionAvailable ? "" : "（未就绪）")
          : "照片按馆藏特征匹配";
    category.options[0].disabled = model.value === "retrieve";
    if (category.options[0].disabled && category.value === "auto")
      category.value = "动物";
    retrieve.disabled = model.value !== "model";
    retrieve.checked =
      model.value !== "model" ||
      sessionStorage.getItem("senzhi-chat-retrieve") !== "off";
    send.disabled = sending || !input.value.trim();
  }
  if (model.value === "model") retrieve.checked = rememberedRetrieve;
  model.onchange = () => {
    sessionStorage.setItem("senzhi-chat-engine", model.value);
    controls();
  };
  retrieve.onchange = () =>
    sessionStorage.setItem(
      "senzhi-chat-retrieve",
      retrieve.checked ? "on" : "off",
    );
  let photo;
  if (signed) {
    const panel = form.querySelector("[data-photo]");
    const info = document.createElement("small");
    info.dataset.photoEngine = "";
    panel.prepend(info);
    photo = uploader(form.querySelector("#chatphoto"), {
      accept: "image/jpeg,image/png",
      compact: true,
      onFiles: (ids) => {
        panel.hidden = !ids.length;
      },
    });
    form.querySelector(".attach-photo").onclick = photo.choose;
  }
  const welcome = () => {
    log.innerHTML =
      '<div class="chat-welcome">' +
      U.icon("leaf") +
      '<h2>知道自然问答</h2><p>你想了解哪种野生动植物？</p><div class="prompt-grid">' +
      prompts
        .map(
          (p, i) =>
            '<button type="button" data-prompt="' +
            i +
            '">' +
            h(p.title) +
            '<span aria-hidden="true">↗</span></button>',
        )
        .join("") +
      "</div></div>";
    log.querySelectorAll("[data-prompt]").forEach(
      (button) =>
        (button.onclick = () => {
          const p = prompts[Number(button.dataset.prompt)];
          if (!signed) {
            guestAnswer(p);
            return;
          }
          input.value = p.title;
          controls();
          input.focus();
        }),
    );
  };
  function guestAnswer(article) {
    log.innerHTML =
      message({ category: "用户", body: article.title }) +
      message({
        body: article.body,
        details: {
          mode: "指南摘录",
          referenceId: article.id,
          referenceTitle: article.title,
        },
      });
    log.insertAdjacentHTML(
      "beforeend",
      '<div class="guest-chat-links">' +
        U.ref("#login?next=chat", "登录后继续问答", "btn") +
        "</div>",
    );
    stream.scrollTop = stream.scrollHeight;
  }
  if (thread) {
    const recent = await U.api("list/message?parentId=" + sid + "&size=24");
    if (!studio.isConnected) return;
    let page = 1;
    const renderRows = (d) => d.rows.slice().reverse().map(message).join("");
    log.innerHTML = renderRows(recent);
    const more = document.createElement("button");
    more.type = "button";
    more.className = "older-messages";
    more.textContent = "查看更早的消息";
    if (recent.total > 24) log.prepend(more);
    more.onclick = () =>
      U.safe(async () => {
        more.disabled = true;
        try {
          const data = await U.api(
            "list/message?parentId=" + sid + "&size=24&page=" + (page + 1),
          );
          const old = stream.scrollHeight;
          more.insertAdjacentHTML("afterend", renderRows(data));
          page = data.page;
          if (page * 24 >= data.total) more.remove();
          stream.scrollTop += stream.scrollHeight - old;
        } finally {
          more.disabled = false;
        }
      });
    stream.scrollTop = stream.scrollHeight;
  } else welcome();
  studio.querySelector("[data-new]").onclick = () => {
    if (sid) U.go("chat");
    else {
      welcome();
      input.value = "";
      if (photo) photo.set(0);
      drawer(false);
      controls();
      input.focus();
    }
  };
  input.value = q.question || "";
  input.oninput = controls;
  input.oncompositionstart = () => (composing = true);
  input.oncompositionend = () => (composing = false);
  input.onkeydown = (e) => {
    if (
      e.key === "Enter" &&
      !e.shiftKey &&
      !e.isComposing &&
      !composing &&
      e.keyCode !== 229
    ) {
      e.preventDefault();
      if (!send.disabled) send.click();
    }
  };
  controls();
  U.submit(form, async () => {
    const question = input.value.trim();
    if (!question || sending) return;
    if (!signed) {
      const guide = prompts.find((p) => p.title === question);
      if (guide) guestAnswer(guide);
      else U.go("login", { next: "chat?" + new URLSearchParams({ question }) });
      return;
    }
    const assetId = photo.get()[0];
    sending = true;
    input.readOnly = true;
    controls();
    const typing = document.createElement("div");
    typing.className = "chat-pending";
    typing.setAttribute("role", "status");
    typing.innerHTML =
      message({ category: "用户", body: question, assetId }) +
      "<p>" +
      U.icon("leaf") +
      " 知道正在" +
      (model.value === "model" ? "生成回答" : "查找资料") +
      "…</p>";
    const initial = log.querySelector(".chat-welcome");
    if (initial) initial.hidden = true;
    log.append(typing);
    stream.scrollTop = stream.scrollHeight;
    try {
      const reply = await U.api("create/message", {
        question,
        sessionId: sid || null,
        assetId,
        imageGroup: form.elements.imageGroup.value,
        generate: model.value === "model",
        retrieve: retrieve.checked,
      });
      if (studio.isConnected) U.go("chat", { session: reply.parentId });
    } catch (e) {
      typing.remove();
      if (initial) initial.hidden = false;
      status.textContent = e.message;
      throw e;
    } finally {
      sending = false;
      input.readOnly = false;
      controls();
    }
  });
}
