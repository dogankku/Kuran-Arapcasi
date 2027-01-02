"use client";
/** Bölüm içi sekmeler: her biri kendi adresine giden bağlantıdır. */
export function Tabs({ base, active, items, label }: {
  base: string; active: string; label: string; items: { id: string; label: string; count?: number }[];
}) {
  return (
    <nav aria-label={label} className="no-scrollbar flex gap-1.5 overflow-x-auto mb-4 -mx-3 px-3 sm:mx-0 sm:px-0">
      {items.map(item => (
        <a key={item.id} href={`#${base}/${item.id}`} aria-current={active === item.id ? "page" : undefined} className={`chip ${active === item.id ? "chip-on" : ""}`}>
          {item.label}{!!item.count && <span className={`tabular-nums ${active === item.id ? "" : "text-brick-dark font-semibold"}`}>{item.count}</span>}
        </a>
      ))}
    </nav>
  );
}
