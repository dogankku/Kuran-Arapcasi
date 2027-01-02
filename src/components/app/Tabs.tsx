"use client";
import { useEffect, useRef } from "react";

/** Bölüm içi sekmeler: her biri kendi adresine giden bağlantıdır. */
export function Tabs({ base, active, items, label }: {
  base: string; active: string; label: string; items: { id: string; label: string; count?: number }[];
}) {
  const list = useRef<HTMLElement>(null);
  // Seçili sekme dar ekranda görünür yere kaydırılır
  useEffect(() => {
    const box = list.current;
    const chosen = box?.querySelector<HTMLElement>("[aria-current]");
    if (box && chosen) box.scrollTo({ left: chosen.offsetLeft - (box.clientWidth - chosen.offsetWidth) / 2 });
  }, [active]);
  return (
    <nav ref={list} aria-label={label} className="tabs no-scrollbar relative flex gap-1.5 overflow-x-auto mb-4 -mx-3 px-3 sm:mx-0 sm:px-0 md:justify-center">
      {items.map(item => (
        <a key={item.id} href={`#${base}/${item.id}`} aria-current={active === item.id ? "page" : undefined} className={`chip min-h-11 ${active === item.id ? "chip-on" : ""}`}>
          {item.label}{!!item.count && <span className={`tabular-nums ${active === item.id ? "" : "text-brick-dark font-semibold"}`}>{item.count}</span>}
        </a>
      ))}
    </nav>
  );
}
