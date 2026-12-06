import * as U from "../../ui.js";
import { uploader } from "../../upload.js";
import { categories } from "./cards.js";
import { observationPicker } from "./observation-picker.js";
export async function composePost(id, q, mark) {
  if (!U.who.id) {
    U.login();
    return;
  }
  const p = id ? await U.api("community/posts/" + id) : null;
  if (mark !== U.epoch) return;
  if (p && !p.canEdit) {
    U.replaceRoute("thread/" + id);
    return;
  }
  U.setRoot(
    '<div class="forum forum-compose"><nav class="forum-crumb">' +
      U.ref("#community", "观察社区") +
      " / " +
      (id ? "编辑" : "发布") +
      '</nav><form class="thread-paper" id="forum-compose"><h1>' +
      (id ? "编辑帖子" : "发布社区分享") +
      '</h1><label>标题<input name="title" maxlength="200" required placeholder="给这次观察起个标题"></label><label>主题<select name="category">' +
      categories.map((c) => "<option>" + U.html(c) + "</option>").join("") +
      '</select></label><label>正文<textarea name="body" rows="7" maxlength="10000" required placeholder="你在哪里看到了什么？哪些细节值得分享？"></textarea></label><fieldset><legend>照片与附件</legend><div data-uploads></div><div class="compose-previews" data-previews></div></fieldset><details ' +
      (p?.observationId || q.observationId ? "open" : "") +
      '><summary>关联我的观察</summary><label>查找个人观察<input type="search" data-observation-search placeholder="搜索观察名称"></label><label>选择观察<select name="observationId"></select></label><small role="status"></small></details><div class="actions"><button type="submit" data-submit class="primary">提交审核</button><button type="submit" data-draft>保存草稿</button>' +
      U.ref("#community", "返回社区") +
      '</div><p class="forum-form-error" role="alert"></p></form></div>',
  );
  const f = document.querySelector("#forum-compose");
  f.elements.title.value = p?.title || "";
  f.elements.body.value = p?.body || "";
  f.elements.category.value = p?.category || categories[0];
  observationPicker(
    f.querySelector("details"),
    p?.observationId || q.observationId,
  );
  const media = new Map((p?.media || []).map((m) => [m.id, m]));
  const files = uploader(f.querySelector("[data-uploads]"), {
    multiple: true,
    existing: [...media.keys()],
    onFiles: (ids, names) => {
      f.querySelector("[data-previews]").innerHTML = ids
        .filter(
          (a) =>
            media.get(a)?.mime?.startsWith("image/") ||
            /\.(jpe?g|png)$/i.test(names?.get(a) || ""),
        )
        .map((a) => '<img alt="待发布照片" src="/api/file/' + a + '">')
        .join("");
    },
  });
  let pending = false;
  f.onsubmit = async (event) => {
    event.preventDefault();
    if (pending) return;
    const error = f.querySelector("[role=alert]");
    error.textContent = "";
    try {
      const selected = files.get();
      if (selected.length > 9) throw Error("每篇最多附九个文件");
      pending = true;
      for (const b of f.querySelectorAll("[type=submit]")) b.disabled = true;
      const body = {
        ...U.formData(f),
        files: selected,
        assetId: selected[0] || null,
        draft: event.submitter?.hasAttribute("data-draft") || false,
      };
      if (p) body.version = p.version;
      const result = await U.api(id ? "edit/" + id : "create/post", body);
      if (mark !== U.epoch) return;
      U.toast(result.state === "草稿" ? "草稿已保存" : "已提交审核");
      U.replaceRoute("thread/" + result.id);
    } catch (e) {
      error.textContent = e.message;
    } finally {
      pending = false;
      for (const b of f.querySelectorAll("[type=submit]")) b.disabled = false;
    }
  };
}
