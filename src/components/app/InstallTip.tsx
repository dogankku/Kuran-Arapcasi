"use client";
// iPhone/iPad Safari, 7 gün boyunca açılmayan sitelerin kaydını silebilir; ana ekrana eklenen uygulama bundan etkilenmez.
import { useEffect, useState } from "react";
import type { Learner } from "@/components/app/useLearner";
import { studiedIds } from "@/lib/learning";
import { lastBackupAt } from "@/lib/storage";
import { daysBetween, dayOf } from "@/lib/day";
import Icon from "@/components/Icon";

const KEY = "ayet-kurulum-notu";

export function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
export function isAppleTouch(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function InstallTip({ learner }: { learner: Learner }) {
  const [kind, setKind] = useState<"install" | "backup" | null>(null);
  const studied = studiedIds(learner.progress).length;
  useEffect(() => {
    let hiddenOn: string | null = null;
    try { hiddenOn = localStorage.getItem(KEY); } catch { /* kayıt kapalı */ }
    if (hiddenOn && daysBetween(hiddenOn, dayOf()) < 21) return;
    const backup = lastBackupAt();
    if (isAppleTouch() && !isStandalone()) setKind("install");
    else if (studied >= 30 && (!backup || daysBetween(dayOf(backup), dayOf()) > 30)) setKind("backup");
  }, [studied]);
  if (!kind) return null;
  const hide = () => { try { localStorage.setItem(KEY, dayOf()); } catch { /* kayıt kapalı */ } setKind(null); };
  return (
    <section className="card p-4 !bg-honey">
      <h2 className="text-xl font-bold text-bronze"><Icon name="kandil" /> {kind === "install" ? "İlerlemen silinmesin" : "Yedek almayı unutma"}</h2>
      <p className="text-sm text-soft leading-relaxed mt-1">
        {kind === "install"
          ? "Safari, bir hafta açılmayan sitelerin kaydını silebilir. Paylaş düğmesinden “Ana Ekrana Ekle”yi seçersen bu olmaz. Ana ekrandaki uygulamanın kaydı Safari'den ayrıdır: önce burada yedek al, sonra orada yükle."
          : `${studied} kelime çalıştın ve kayıt yalnız bu cihazda. Arada bir yedek dosyası indirmek iyi olur.`}
      </p>
      <div className="flex gap-2 mt-3">
        <a href="#ilerleme" className="btn btn-primary">Yedek al</a>
        <button type="button" onClick={hide} className="btn btn-plain">Şimdi değil</button>
      </div>
    </section>
  );
}
