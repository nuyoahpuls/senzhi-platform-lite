import { api, go, item, ref, safe, url } from "../ui.js";
import { mapView } from "../maps.js";

export async function areaLayers(host, areas, initial) {
  host.innerHTML = '<label>作业区<select data-area></select></label><div data-layers></div>';
  const picker = host.querySelector("[data-area]"), panel = host.querySelector("[data-layers]");
  areas.forEach(a => picker.add(new Option(a.title, a.id, false, a.id === initial)));
  let serial = 0;
  async function load() {
    const request = ++serial;
    panel.textContent = "正在读取区域任务和样本…";
    const {area,zones,tasks,layers} = await api("areas/" + Number(picker.value) + "/map");
    if (request !== serial || !panel.isConnected) return;
    panel.innerHTML = '<label>分区<select data-zone><option value="">全部分区</option></select></label>' +
      '<div data-map></div><div data-records></div>';
    const zone = panel.querySelector("[data-zone]");
    zones.forEach(z => zone.add(new Option(z.title,z.id)));
    function draw() {
      const selected = Number(zone.value);
      const records = layers.filter(r => !selected || r.zoneId === selected);
      const visibleTasks = tasks.filter(t => !selected || t.details.zoneId == selected);
      const points = records.filter(r => r.kind === "point" && r.longitude != null && r.latitude != null);
      mapView(panel.querySelector("[data-map]"), {
        areas: [{name:area.title,geometry:area.details.boundary}, ...zones.filter(z => !selected || z.id === selected)
          .map(z => ({name:z.title, geometry:z.details.boundary, pick:() => {zone.value = z.id; draw();}}))],
        points: points.map(p => ({xy:[+p.longitude,+p.latitude], label:p.title + " · 计划 v" + p.version,
          pick:() => go("item/" + p.id, {space:"work"})})),
      });
      const samples = records.filter(x => x.kind === "sample");
      const section = (name, links) => '<h3>' + name + '（' + links.length + '）</h3><div class="actions">' +
        (links.join(" ") || "暂无记录") + '</div>';
      panel.querySelector("[data-records]").innerHTML = section("区内任务", visibleTasks.map(t =>
        item(t.id,t.title + " · " + t.state))) + section("计划点", points.map(p => item(p.id,p.title + " · v" + p.version))) +
        section("关联样本", samples.map(s => item(s.id,s.title + " · 任务 #" + s.taskId))) +
        ref(url("list/task",{areaId:area.id,space:"work"}),"查看本区任务列表","btn");
    }
    zone.onchange = draw;
    draw();
  }
  picker.onchange = () => safe(load);
  await load();
}
