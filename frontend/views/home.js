import { renderTemplate } from "../templates.js";
// 平台首页：图鉴搜索、统计、功能入口、精选物种、科普 / 社区 / 问答动态。
import * as U from "../ui.js";
const { html: h, ref, icon, api, go, setRoot, submit, nfmt } = U;

const ENTRIES = [
  ["identify/image", "camera", "识图", "上传影像辨识物种"],
  ["identify/audio", "sound", "知音", "试听与声音辨识"],
  ["atlas", "book", "知识", "按分类查找物种"],
  ["chat", "chat", "知道", "提问并查看出处"],
  ["community", "users", "观察社区", "分享笔记与科普"],
  ["list/question", "help", "专家问答", "提交问题与鉴定"],
  ["fieldmap", "map", "野外作业", "地图、定位与采集"],
  ["workspace", "grid", "我的工作台", "个人记录与角色业务"],
];
const METRICS = [
  ["species", "收录物种"],
  ["taxa", "分类节点"],
  ["refs", "关联资料"],
  ["samples", "公开媒体样本"],
];
const speciesCard = (x) =>
  renderTemplate("home/species-card", {
    id: x.id,
    title: h(x.title),
    assetId: x.assetId,
    caption: h(x.title),
    latin: h(x.details.latin),
  });

function hero(data) {
  const photo = data.species.find((s) => s.assetId);
  const hot = data.species
    .slice(0, 5)
    .map((s) => ref(U.url("atlas", { q: s.title }), s.title))
    .join("");
  return renderTemplate("home/search-panel", {
    searchIcon: icon("search"),
    popularSearches: hot,
    featuredPhoto: photo
      ? renderTemplate("home/featured-photo", {
          assetId: photo.assetId,
          title: h(photo.title),
          caption: h(photo.title),
          latin: h(photo.details.latin),
          credit: photo.details.photoCredit
            ? renderTemplate("home/photo-credit", {
                photoCredit: h(photo.details.photoCredit),
              })
            : "",
        })
      : "",
  });
}

function feed(label, kind, items) {
  return renderTemplate("home/feed-panel", {
    label,
    allItemsLink: ref("#list/" + kind, "查看全部"),
    items:
      items
        .map((x) =>
          renderTemplate("home/feed-line", { item: U.item(x.id, x.title) }),
        )
        .join("") || renderTemplate("home/empty-feed"),
  });
}

export async function home(mark) {
  const data = await api("home");
  if (mark !== U.epoch) return;
  setRoot(
    renderTemplate("home/page", {
      searchPanel: hero(data),
      metrics: METRICS.map(([k, l]) =>
        renderTemplate("home/metric", {
          count: nfmt(data.counts[k]),
          label: l,
        }),
      ).join(""),
      entries: ENTRIES.map(([p, i, t, d]) =>
        renderTemplate("home/entry", {
          route: p,
          icon: icon(i),
          title: t,
          description: d,
        }),
      ).join(""),
      allSpeciesLink: ref("#atlas", "浏览全部物种"),
      speciesCards:
        data.species.slice(0, 4).map(speciesCard).join("") ||
        renderTemplate("home/no-species"),
      articles: feed("科普与指南", "article", data.articles),
      posts: feed("观察社区", "post", data.posts),
      questions: feed("专家问答", "question", data.questions),
      year: new Date().getFullYear(),
    }),
  );
  submit(document.querySelector("#homesearch"), (v) => go("atlas", { q: v.q }));
}
