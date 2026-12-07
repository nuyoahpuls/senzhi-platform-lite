import { renderTemplate } from "./templates.js";
import * as U from "./ui.js";

export function speciesNetwork(host, detail, relations, observations) {
  if (!host) return;
  const species = detail.row,
    h = U.html;
  const groups = new Map();
  for (const edge of relations) {
    const label = edge.category || "知识关系";
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(edge);
  }
  const taxonomy = detail.path.filter((p) => p.rank !== "种");
  const node = (label, entries) => ({ label, entries });
  const nodes = [
    node(
      "分类",
      taxonomy.map((p) => ({
        title: p.label,
        url: U.url("atlas", { taxonId: p.id }),
        note: p.rank,
      })),
    ),
    ...Array.from(groups, ([label, entries]) => node(label, entries)),
    node(
      "媒体样本",
      [
        ["图像", detail.imageCount],
        ["音频", detail.audioCount],
      ].map(([category, count]) => ({
        title: category + " · " + count,
        url: U.url("list/sample", { speciesId: species.id, category }),
      })),
    ),
    node("公开观察", [
      {
        title: "公开观察 · " + observations,
        url: U.url("list/observation", {
          speciesId: species.id,
          publicOnly: true,
        }),
      },
    ]),
  ];
  let selected = Math.max(
      0,
      nodes.findIndex((x) => x.label === "食物来源" || x.label === "栖息生境"),
    ),
    version = 0;
  host.className = "graph-panel";
  host.innerHTML = renderTemplate("atlas/species-network-graph-field");
  const field = host.querySelector(".graph-field"),
    lines = field.querySelector("svg"),
    info = host.querySelector(".graph-info");
  field.querySelector("b").textContent = species.title;
  // Place the available relationship types around the species. A long list stays accessible below.
  const visible =
    nodes.length <= 6 ? nodes : nodes.slice(0, 5).concat(node("更多关系", []));
  visible.forEach((group, i) => {
    const angle = (2 * Math.PI * i) / visible.length - Math.PI / 2,
      x = 50 + 33 * Math.cos(angle),
      y = 50 + 35 * Math.sin(angle);
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    for (const [attr, value] of Object.entries({
      x1: 50,
      y1: 50,
      x2: x,
      y2: y,
    }))
      line.setAttribute(attr, value);
    lines.append(line);
    const button = document.createElement("button");
    button.type = "button";
    button.style.left = x + "%";
    button.style.top = y + "%";
    button.textContent = group.label;
    button.onclick = () => draw(group.label === "更多关系" ? 5 : i);
    field.append(button);
  });
  async function edgeDetail(edge, box, versionAtClick) {
    box.textContent = "正在读取知识实体…";
    try {
      const d = await U.api("relations/" + edge.id + "/neighbors");
      if (version !== versionAtClick || !host.isConnected) return;
      const entity = d.entity,
        source = edge.details?.source || entity.source;
      box.innerHTML = renderTemplate("atlas/edge-detail-graph-links-2", {
        name: h(entity.name),
        id: Number(entity.id),
        category:
          edge.category !== "栖息生境" && edge.body
            ? renderTemplate("atlas/edge-detail", { body: h(edge.body) })
            : "",
        item: U.item(edge.id, "查看关系记录"),
        source: source
          ? U.ext(source, edge.details?.publisher || "资料出处")
          : "",
        length: d.species.length
          ? renderTemplate("atlas/edge-detail-graph-links", {
              length: d.terms.length
                ? "含相同生境词的物种"
                : "关联同一实体的物种",
              length2: d.terms.length
                ? renderTemplate("atlas/edge-detail-2", {
                    terms: h(d.terms.join("、")),
                  })
                : "",
              species: d.species.map((s) => U.item(s.id, s.title)).join(""),
            })
          : renderTemplate("atlas/edge-detail-muted"),
      });
    } catch (e) {
      if (version === versionAtClick) box.textContent = e.message;
    }
  }
  function draw(index) {
    selected = index;
    version++;
    const group = nodes[selected],
      isRelation = groups.has(group.label);
    field
      .querySelectorAll("button")
      .forEach((b, i) =>
        b.setAttribute(
          "aria-pressed",
          String(i === Math.min(index, visible.length - 1)),
        ),
      );
    info.innerHTML = renderTemplate("atlas/draw-5", {
      length:
        nodes.length > 6
          ? renderTemplate("atlas/draw-2", {
              nodes: nodes
                .map((g, i) =>
                  renderTemplate("atlas/draw", {
                    i,
                    i2: i === index ? "selected" : "",
                    label: h(g.label),
                  }),
                )
                .join(""),
            })
          : "",
      label: h(group.label),
      isRelation: isRelation
        ? renderTemplate("atlas/draw-4", {
            entries: group.entries
              .map((e, i) =>
                renderTemplate("atlas/draw-3", { i, title: h(e.title) }),
              )
              .join(""),
          })
        : renderTemplate("atlas/draw-graph-links", {
            entries: group.entries
              .map((e) =>
                U.ref(e.url, (e.note ? e.note + " · " : "") + e.title),
              )
              .join(""),
          }),
    });
    const types = info.querySelector("[data-type]");
    if (types) types.onchange = () => draw(Number(types.value));
    if (isRelation) {
      const picker = info.querySelector("[data-edge]"),
        box = info.querySelector("[data-detail]");
      const show = () =>
        edgeDetail(group.entries[Number(picker.value)], box, ++version);
      picker.onchange = show;
      show();
    }
  }
  draw(selected);
}
