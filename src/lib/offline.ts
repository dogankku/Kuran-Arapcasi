// İnternetsiz kullanım: verilen dosyalar public/sw.js önbelleğinde yoksa arka planda iner.
export function keepOffline(urls: string[]): void {
  if (!urls.length || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.ready.then(registration => registration.active?.postMessage(urls)).catch(() => { /* gizli sekme ya da kapalı depolama: site yine internetle çalışır */ });
}
