// QUIZ PWA — Service Worker
// При установке кэширует index.html и ВСЕ файлы, на которые он ссылается (JS, CSS, иконки, манифест),
// поэтому приложение работает офлайн уже после ПЕРВОГО открытия.
const CACHE_NAME = "quiz-shell-v4";
const BASE_URL = new URL("./", self.registration.scope);
const EXTRA_FILES = ["manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png"];

async function precache() {
  const cache = await caches.open(CACHE_NAME);
  const response = await fetch(BASE_URL.href, { cache: "reload" });
  if (!response.ok) throw new Error("Не удалось загрузить index.html для офлайн-кэша");
  const html = await response.clone().text();
  await cache.put(BASE_URL.href, response);

  const urls = new Set(EXTRA_FILES.map((path) => new URL(path, BASE_URL).href));
  for (const match of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
    const url = new URL(match[1], BASE_URL);
    if (url.origin === self.location.origin && url.pathname.startsWith(BASE_URL.pathname)) {
      urls.add(url.href);
    }
  }
  await Promise.all([...urls].map((url) => cache.add(url)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache());
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

// Сеть в приоритете (всегда свежая версия), при отсутствии сети — кэш.
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok && new URL(event.request.url).origin === self.location.origin) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(async () =>
        (await caches.match(event.request, { ignoreSearch: true })) ||
        (event.request.mode === "navigate" ? await caches.match(BASE_URL.href) : undefined) ||
        Response.error()
      )
  );
});
