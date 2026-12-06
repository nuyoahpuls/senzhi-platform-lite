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
  '<a class="species-card" href="#item/' +
  x.id +
  '"><img loading="lazy" alt="' +
  h(x.title) +
  '" src="/api/file/' +
  x.assetId +
  '"><div><strong>' +
  h(x.title) +
  '</strong><em class="latin">' +
  h(x.details.latin) +
  "</em></div></a>";

function hero(data) {
  const photo = data.species.find((s) => s.assetId);
  const hot = data.species
    .slice(0, 5)
    .map((s) => ref(U.url("atlas", { q: s.title }), s.title))
    .join("");
  return (
    '<section class="hero"><div class="hero-text"><h1>野生动植物图鉴</h1>' +
    "<p>输入中文名、学名或异名查找物种。</p>" +
    '<form class="searchbar" id="homesearch">' +
    icon("search") +
    '<input aria-label="搜索物种" name="q" placeholder="搜索物种，如银杏、白鹭"><button class="primary">查图鉴</button></form>' +
    '<div class="hotwords"><span>热门</span>' +
    hot +
    "</div></div>" +
    (photo
      ? '<figure><img src="/api/file/' +
        photo.assetId +
        '" alt="' +
        h(photo.title) +
        '"><figcaption>' +
        h(photo.title) +
        " <em>" +
        h(photo.details.latin) +
        "</em>" +
        (photo.details.photoCredit ? "<small>" + h(photo.details.photoCredit) + "</small>" : "") +
        "</figcaption></figure>"
      : "") +
    "</section>"
  );
}

function feed(label, kind, items) {
  return (
    '<section class="panel"><div class="sectionhead"><h2>' +
    label +
    "</h2>" +
    ref("#list/" + kind, "查看全部") +
    "</div>" +
    (items.map((x) => '<div class="line">' + U.item(x.id, x.title) + "</div>").join("") ||
      '<p class="muted">暂无内容</p>') +
    "</section>"
  );
}

export async function home(mark) {
  const data = await api("home");
  if (mark !== U.epoch) return;
  setRoot(
    hero(data) +
      '<div class="metrics">' +
      METRICS.map(
        ([k, l]) =>
          '<div class="metric"><b>' +
          nfmt(data.counts[k]) +
          "</b><span>" +
          l +
          "</span></div>",
      ).join("") +
      "</div>" +
      '<section class="section"><div class="sectionhead"><h2>识别与探索</h2></div><div class="entrygrid">' +
      ENTRIES.map(
        ([p, i, t, d]) =>
          '<a class="entry" href="#' +
          p +
          '"><i>' +
          icon(i) +
          "</i><span><b>" +
          t +
          "</b><small>" +
          d +
          "</small></span></a>",
      ).join("") +
      "</div></section>" +
      '<section class="section"><div class="sectionhead"><h2>精选物种</h2>' +
      ref("#atlas", "浏览全部物种") +
      '</div><div class="cards">' +
      (data.species.slice(0, 4).map(speciesCard).join("") || '<p class="muted">暂无物种照片</p>') +
      "</div></section>" +
      '<div class="section panels">' +
      feed("科普与指南", "article", data.articles) +
      feed("观察社区", "post", data.posts) +
      feed("专家问答", "question", data.questions) +
      "</div>" +
      '<footer class="sitefoot"><span>© ' +
      new Date().getFullYear() +
      " 森知 · 野生动植物识别与知识服务平台</span><nav>" +
      '<a href="/api/android.apk">安卓客户端</a><a href="/api/catalog.zip">物种数据下载</a><a href="#list/article">科普与指南</a>' +
      "</nav></footer>",
  );
  submit(document.querySelector("#homesearch"), (v) => go("atlas", { q: v.q }));
}
