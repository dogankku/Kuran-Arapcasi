"use client";
// Çevrimdışı açılış için public/sw.js dosyasını kaydeder ve o ana kadar inen dosyaları ona bildirir.
import { useEffect } from "react";
import { APP_VERSION } from "@/data/version";
import { BASE_PATH } from "@/lib/asset";

/** Henüz kullanılmamış yazı tipleri (ör. kalın Arapça) inmez; adresleri stil dosyasından alınıp önceden saklanır. */
function fontUrls(): string[] {
  return [...document.styleSheets].flatMap(sheet => {
    try {
      return [...sheet.cssRules].filter(rule => rule instanceof CSSFontFaceRule)
        .flatMap(rule => [...rule.style.getPropertyValue("src").matchAll(/url\("?([^")]+)"?\)/g)].map(m => new URL(m[1], sheet.href ?? location.href).href));
    } catch { return []; }
  });
}

export function Offline() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register(`${BASE_PATH}/sw.js?v=${APP_VERSION}`, { scope: `${BASE_PATH}/` })
      .then(() => navigator.serviceWorker.ready)
      .then(registration => registration.active?.postMessage([...performance.getEntriesByType("resource").map(entry => entry.name), ...fontUrls()]))
      .catch(() => { /* gizli sekme ya da kapalı depolama: site yine internetle çalışır */ });
  }, []);
  return null;
}
