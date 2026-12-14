// Minimal service worker: makes homeN installable (so it appears in the phone's share menu).
// It does not cache anything; every request goes to the network as usual.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
