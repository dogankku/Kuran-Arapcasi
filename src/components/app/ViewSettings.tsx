"use client";
// Görünüm ayarları: yazı boyu, gündüz/gece, hafız sesinin hızı ve otomatik ses.
import { useEffect, useState } from "react";
import { DEFAULT_VIEW, readView, saveView, type View } from "@/lib/view";
import { autoSound, setAutoSound } from "@/lib/audio";
import { Ar, Sheet, SheetClose } from "@/components/ui";

function Choice<T extends string>({ label, value, items, onPick }: { label: string; value: T; items: { id: T; label: string; className?: string }[]; onPick: (id: T) => void }) {
  return (
    <fieldset className="mb-4 border-0 p-0 m-0">
      <legend className="font-semibold mb-1.5 p-0">{label}</legend>
      <div className="grid gap-1 p-1 rounded-2xl bg-sand" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map(item => (
          <button key={item.id} type="button" aria-pressed={value === item.id} onClick={() => onPick(item.id)}
            className={`min-h-12 rounded-xl px-1.5 font-medium leading-tight ${value === item.id ? "bg-paper text-leaf shadow-sm font-semibold" : "text-soft"} ${item.className ?? ""}`}>{item.label}</button>
        ))}
      </div>
    </fieldset>
  );
}

function useView(): [View, (next: Partial<View>) => void] {
  const [view, setView] = useState<View>(DEFAULT_VIEW);
  useEffect(() => setView(readView()), []);
  return [view, next => setView(saveView(next))];
}

/** Gündüz / gece seçimi; Kur'an Oku ekranının ayarlarında da kullanılır */
export function ThemeChoice() {
  const [view, change] = useView();
  return (
    <Choice label="Görünüm" value={view.theme} onPick={theme => change({ theme })}
      items={[{ id: "gunduz", label: "Gündüz" }, { id: "gece", label: "Gece" }, { id: "cihaz", label: "Cihaza göre" }]} />
  );
}

export function ViewSettings() {
  const [view, change] = useView();
  const [sound, setSound] = useState(true);
  useEffect(() => setSound(autoSound()), []);
  return (
    <div>
      <Choice label="Yazı boyu" value={view.size} onPick={size => change({ size })}
        items={[{ id: "normal", label: "Normal", className: "text-sm" }, { id: "buyuk", label: "Büyük" }, { id: "cokbuyuk", label: "Çok büyük", className: "text-lg" }]} />
      <div className="card-soft px-4 py-3 mb-4 text-center"><Ar className="block text-3xl">رَبِّ زِدْنِي عِلْمًا</Ar><p>“Rabbim, ilmimi artır.” <span className="text-muted text-sm">Tâhâ 114</span></p></div>
      <ThemeChoice />
      <Choice label="Derslerde hafız sesi" value={view.slow ? "yavas" : "olagan"} onPick={id => change({ slow: id === "yavas" })}
        items={[{ id: "olagan", label: "Olağan hız" }, { id: "yavas", label: "Yavaş" }]} />
      <label className="flex items-center gap-3 min-h-12 cursor-pointer">
        <span className="flex-1"><span className="block font-semibold">Ses kendiliğinden çalsın</span><span className="block text-muted text-sm">Yeni kelime gelince ve cevaptan sonra</span></span>
        <input type="checkbox" checked={sound} onChange={event => { setSound(event.target.checked); setAutoSound(event.target.checked); }} className="w-6 h-6 accent-[var(--color-leaf)]" />
      </label>
    </div>
  );
}

export function ViewSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} label="Görünüm ve ses">
      <div className="p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3"><h2 className="text-2xl font-bold">Görünüm ve ses</h2><SheetClose onClose={onClose} /></div>
        <ViewSettings />
      </div>
    </Sheet>
  );
}
