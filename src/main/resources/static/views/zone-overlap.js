import { api, modal, closeModal, html, toast, go, safe } from "../ui.js";
export async function saveZone(path, data) {
  try {
    const row = await api(path, data);
    closeModal();
    toast("分区已保存");
    go("item/" + row.id);
  } catch (error) {
    if (error.details?.code !== "zone_overlap") throw error;
    const { zones, confirmation } = error.details;
    const dialog = modal(
      "确认分区重叠",
      "<p>拟保存的边界与以下分区有共同面积。</p><ul>" +
        zones.map((s) => "<li>" + html(s) + "</li>").join("") +
        '</ul><div class="actions"><button type="button" data-back>返回调整</button><button class="primary" type="button" data-confirm>确认重叠并保存</button></div>',
    );
    dialog.querySelector("[data-back]").onclick = closeModal;
    const confirm = dialog.querySelector("[data-confirm]");
    confirm.onclick = () =>
      safe(async () => {
        confirm.disabled = true;
        try {
          await saveZone(path, { ...data, overlapConfirmation: confirmation });
        } finally {
          confirm.disabled = false;
        }
      });
  }
}
