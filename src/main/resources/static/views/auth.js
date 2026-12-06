// 登录、注册、找回密码。左侧展示一张物种照片，右侧是表单。
import * as U from "../ui.js";
const { html: h, icon, api, go, url, toast, setRoot } = U;

let featured = null;

const PAGES = {
  login: {
    title: "登录",
    lead: "使用森知账号继续",
    submit: "登录",
    fields: [
      ["login", "账号", "text", "username"],
      ["password", "密码", "password", "current-password"],
    ],
  },
  register: {
    title: "注册账号",
    lead: "注册后可保存识别、观察、收藏与提问记录",
    submit: "注册",
    fields: [
      ["login", "账号", "text", "username"],
      ["name", "姓名", "text", "name"],
      ["email", "邮箱", "email", "email", "选填"],
      ["password", "密码", "password", "new-password", "至少 8 位"],
    ],
  },
  reset: {
    title: "找回密码",
    lead: "使用注册时保存的恢复码设置新密码",
    submit: "重置密码",
    fields: [
      ["login", "账号", "text", "username"],
      ["recovery", "恢复码", "text", "off"],
      ["password", "新密码", "password", "new-password", "至少 8 位"],
    ],
  },
};

function field([name, label, type, auto, hint], kind) {
  const optional = hint === "选填";
  const input =
    '<input name="' +
    name +
    '" type="' +
    type +
    '" autocomplete="' +
    auto +
    '"' +
    (optional ? "" : " required") +
    (hint && !optional ? ' placeholder="' + hint + '"' : "") +
    (name === "login" ? ' autocapitalize="off" spellcheck="false"' : "") +
    ">";
  const forgot =
    kind === "login" && name === "password"
      ? U.ref(url("reset", currentQuery()), "忘记密码？")
      : optional
        ? "<small>选填</small>"
        : "";
  return (
    '<label class="field"><span>' +
    label +
    forgot +
    "</span>" +
    (type === "password"
      ? '<div class="password-field">' +
        input +
        '<button type="button" data-reveal aria-label="显示密码">' +
        icon("eye") +
        "</button></div>"
      : input) +
    "</label>"
  );
}

function currentQuery() {
  const q = U.route().q;
  return q.next ? { next: q.next } : {};
}

function switcher(kind) {
  const q = currentQuery();
  if (kind === "login")
    return "还没有账号？" + U.ref(url("register", q), "注册");
  if (kind === "register")
    return "已有账号？" + U.ref(url("login", q), "登录");
  return U.ref(url("login", q), "返回登录");
}

async function showPhoto() {
  const box = document.querySelector("[data-visual]");
  if (!box) return;
  try {
    featured = featured || (await api("home")).species;
  } catch (e) {
    return;
  }
  const s = featured.find((x) => x.assetId);
  if (!s || !box.isConnected) return;
  const img = new Image();
  img.alt = s.title;
  img.onload = () => img.classList.add("ready");
  img.src = "/api/file/" + s.assetId;
  box.prepend(img);
  box.querySelector("figcaption").innerHTML =
    U.item(s.id, s.title) +
    "<em>" +
    h(s.details.latin) +
    "</em>" +
    (s.details.photoCredit ? "<small>" + h(s.details.photoCredit) + "</small>" : "");
}

function showRecovery(code) {
  const main = document.querySelector(".auth-main");
  main.querySelector("form").hidden = true;
  main.querySelector(".auth-switch").hidden = true;
  main.querySelector(".auth-heading").innerHTML =
    "<h1>注册成功</h1><p>请保存下面的恢复码，找回密码时需要用到，它只显示这一次。</p>";
  main.querySelector("[data-out]").innerHTML =
    '<div class="recovery"><code><span>' +
    h(code) +
    '</span><button type="button" data-copy>复制</button></code></div>' +
    U.ref(url("login", currentQuery()), "去登录", "primary");
  main.querySelector("[data-copy]").onclick = async (e) => {
    try {
      await navigator.clipboard.writeText(code);
      e.target.textContent = "已复制";
    } catch (err) {
      toast("复制失败，请手动选择恢复码", true);
    }
  };
}

export function auth(kind, q) {
  const page = PAGES[kind];
  setRoot(
    '<div class="auth-page"><div class="auth-card">' +
      '<figure class="auth-visual" data-visual><figcaption></figcaption></figure>' +
      '<section class="auth-main"><header class="auth-heading"><h1>' +
      page.title +
      "</h1><p>" +
      page.lead +
      '</p></header><form class="auth-form" novalidate>' +
      page.fields.map((f) => field(f, kind)).join("") +
      '<p class="form-error" role="alert" data-error hidden></p><button class="primary auth-submit">' +
      page.submit +
      '</button></form><p class="auth-switch">' +
      switcher(kind) +
      "</p><div data-out></div></section></div></div>",
  );
  const form = document.querySelector(".auth-form");
  form.querySelectorAll("[data-reveal]").forEach((b) => {
    b.onclick = () => {
      const input = b.previousElementSibling,
        shown = input.type === "text";
      input.type = shown ? "password" : "text";
      b.innerHTML = icon(shown ? "eye" : "eyeoff");
      b.setAttribute("aria-label", shown ? "显示密码" : "隐藏密码");
    };
  });
  form.querySelector("input").focus();
  showPhoto();
  const error = form.querySelector("[data-error]"),
    button = form.querySelector(".auth-submit");
  const fail = (message, input) => {
    error.textContent = message;
    error.hidden = false;
    if (input) input.focus();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    error.hidden = true;
    const v = U.formData(form);
    const missing = page.fields.find(
      ([name, , , , hint]) => hint !== "选填" && !String(v[name] || "").trim(),
    );
    if (missing)
      return fail("请填写" + missing[1], form.elements[missing[0]]);
    if (String(v.password).length < 8)
      return fail("密码至少 8 位", form.elements.password);
    button.disabled = true;
    button.textContent = "请稍候…";
    try {
      const result = await api("auth/" + kind, v);
      if (kind === "login") {
        sessionStorage.setItem("senzhi-last-login", result.login);
        U.user(result);
        go(
          q.next && !["login", "register", "reset"].includes(q.next)
            ? q.next
            : result.role === "SUPER"
              ? "overview"
              : "workspace",
        );
      } else if (kind === "reset") {
        toast("新密码已保存，请重新登录");
        go("login", currentQuery());
      } else showRecovery(result.recovery);
    } catch (x) {
      if (kind === "login" && x.status === 401 && sessionStorage.getItem("senzhi-last-login") === v.login.trim().toLowerCase())
        fail("请重新输入密码，或使用找回密码。", form.elements.password);
      else if (kind === "login" && x.status === 401)
        fail("请重新输入密码，并核对账号。忘记密码可使用恢复码找回。", form.elements.password);
      else fail(x.message);
    } finally {
      button.disabled = false;
      button.textContent = page.submit;
    }
  };
}
