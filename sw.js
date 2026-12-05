/* =========================================================
 * SW.JS — service worker cho PWA (chơi offline sau lần mở đầu)
 *
 * Chiến lược: NETWORK-FIRST cho mọi file cùng origin.
 *   · Có mạng  → luôn lấy bản mới (sửa code là thấy ngay, không bị cache cũ).
 *   · Mất mạng → trả bản đã lưu trong cache (mở lại vẫn chơi được).
 * Không cache: request khác origin, POST, WebSocket và chính sw.js.
 * ========================================================= */
'use strict';

const CACHE = 'stickstrike-v1';
const PRECACHE = [
  './',
  './index.html',
  './css/style.css',
  './js/config.js',
  './js/main.js',
  './js/game/practice.js',
  './js/game/ghost.js',
  './js/game/gadgets.js',
  './js/game/cored.js',
  './js/entities/grapple.js',
  './js/ui/debug.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(PRECACHE))
      .catch(() => { /* thiếu file nào đó cũng không chặn cài đặt */ })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;      // CDN / API ngoài: để trình duyệt tự lo
  if (url.pathname.endsWith('/sw.js')) return;     // không cache chính service worker

  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => {
        if (hit) return hit;
        // điều hướng offline mà chưa có cache → trả trang chính
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      }))
  );
});
