import { renderTemplate } from "../templates.js";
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
      renderTemplate("editor/save-zone-actions", {
        zones: zones
          .map((s) => renderTemplate("editor/dialog", { s: html(s) }))
          .join(""),
      }),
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
