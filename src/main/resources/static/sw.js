const CACHE = "senzhi-field-open-v1";
const SHELL = [
  "/",
  "/index.html",
  "/css/main.css",
  "/css/base/tokens.css",
  "/css/base/reset.css",
  "/css/base/controls.css",
  "/css/layout/header.css",
  "/css/layout/rail.css",
  "/css/layout/page.css",
  "/css/components/cards.css",
  "/css/components/table.css",
  "/css/components/feedback.css",
  "/css/components/form.css",
  "/css/components/map.css",
  "/css/pages/home.css",
  "/css/pages/auth.css",
  "/css/pages/workspace.css",
  "/css/pages/atlas.css",
  "/css/pages/detail.css",
  "/css/pages/identify.css",
  "/css/pages/chat.css",
  "/css/pages/admin.css",
  "/css/pages/field.css",
  "/css/base/compat.css",
  "/app.js",
  "/ui.js",
  "/components/record-table.js",
  "/components/pagination.js",
  "/views/public-resources.js",
  "/css/pages/resources.css",
  "/views/access.js",
  "/views/species-search.js",
  "/forms.js",
  "/browse.js",
  "/navigation.js",
  "/maps.js",
  "/basemap.js",
  "/field-map.js",
  "/field-kit.js",
  "/recognition.js",
  "/identify-view.js",
  "/chat-view.js",
  "/upload.js",
  "/admin-audit.js",
  "/species-network.js",
  "/views/home.js",
  "/views/model-options.js",
  "/views/chat-provenance.js",
  "/views/recognition-result.js",
  "/views/community/feed.js",
  "/views/community/cards.js",
  "/views/community/credit.js",
  "/views/overview-samples.js",
  "/views/bird-recordings.js",
  "/views/notice-badge.js",
  "/views/community/observation-picker.js",
  "/views/community/compose.js",
  "/views/community/thread.js",
  "/views/community/discussion.js",
  "/css/pages/community.css",
  "/css/pages/discussion.css",
  "/views/zone-overlap.js",
  "/views/area-layers.js",
  "/views/auth.js",
  "/views/account.js",
];
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL.map(path => new Request(path, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("senzhi-field-") && k !== CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (
    e.request.method !== "GET" ||
    u.origin !== location.origin ||
    !SHELL.includes(u.pathname)
  )
    return;
  e.respondWith(
    fetch(e.request, { cache: "no-cache" })
      .then((r) => {
        if (r.ok) {
          const copy = r.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
        }
        return r;
      })
      .catch(() => caches.match(e.request).then((r) => r || Response.error())),
  );
});
