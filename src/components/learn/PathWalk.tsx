"use client";
// Hafıza yolu: kısa surenin her ayeti hayaldeki bir yolun durağına yerleştirilir; sonra aynı yol, ayetleri hatırlayarak yürünür.
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { PATHS_BY_SURAH, type Station } from "@/data/loci";
import { surahs } from "@/data/surahs";
import { ayahUrl, stopAudio } from "@/lib/audio";
import { sceneParts, stationPicture } from "@/lib/anchors";
import { Ar, Listen } from "@/components/ui";
import Icon from "@/components/Icon";

export function PathWalk({ surah, recall, onFinish }: {
  surah: number;
  /** Yol daha önce kuruldu: yalnız duraklar gösterilir, ayetler hatırlanır */
  recall: boolean;
  /** slips: takılınan ayetlerin numaraları */
  onFinish: (slips: number[], stations: number) => void;
}) {
  const path = PATHS_BY_SURAH[surah];
  const info = useMemo(() => surahs.find(s => s.id === surah)!, [surah]);
  const [walking, setWalking] = useState(recall);
  const [at, setAt] = useState(0);
  const [opened, setOpened] = useState(0);
  const [hint, setHint] = useState(false);
  const [slips, setSlips] = useState<number[]>([]);
  const [over, setOver] = useState(false);
  useEffect(() => stopAudio, [at]);

  const station = path.stations[at];
  const verse = info.verses[at];
  const tokens = verse.arabic.trim().split(/\s+/);
  const last = at === path.stations.length - 1;
  const whole = opened >= tokens.length;
  const show = (next: number) => { setAt(next); setOpened(0); setHint(false); window.scrollTo({ top: 0 }); };
  const startWalk = () => { setWalking(true); setSlips([]); setOver(false); show(0); };
  const rate = (good: boolean) => {
    const next = good ? slips : [...slips, verse.number];
    setSlips(next);
    if (!last) { show(at + 1); return; }
    setOver(true);
    window.scrollTo({ top: 0 });
  };

  if (over) {
    return (
      <div className="text-center">
        <Trail stations={path.stations} at={-1} slips={slips} done />
        <h3 className="text-2xl font-bold mt-4">{path.stations.length} duraktan {path.stations.length - slips.length} tanesini hatırladın</h3>
        <p className="text-muted leading-relaxed mt-1 max-w-md mx-auto">
          {slips.length ? `Takıldığın duraklar: ${slips.map(n => path.stations[n - 1].name).join(", ")}. Yolu yakında yeniden yürürüz.` : "Yolu takılmadan yürüdün. Bir dahaki yürüyüşü daha ileri bir güne koyuyorum."}
        </p>
        <div className="grid gap-2 mt-5 max-w-md mx-auto">
          <button type="button" onClick={() => onFinish(slips, path.stations.length)} className="btn btn-primary btn-big">Tamam</button>
          {slips.length > 0 && <button type="button" onClick={startWalk} className="btn btn-outline">Yolu bir daha yürü</button>}
        </div>
      </div>
    );
  }
  return (
    <div>
      {at === 0 && (
        <p className="text-soft leading-relaxed mb-3">
          {walking ? "Gözünün önünden aynı yolu geçir. Her durakta ayeti içinden oku, sonra aç."
            : `Hayalinde bir yola çıkıyoruz: ${path.place}. Her ayeti bir durağa bırak; yolu yürüyünce ayetler sırasıyla gelir.`}
        </p>
      )}
      <Trail stations={path.stations} at={at} slips={slips} done={false} />

      {walking ? (
        <div className="hcard hcard-row mt-3">
          <StationPicture station={station} />
          <p className="hcap"><span className="hread block">{at + 1}. {station.name}</span>{hint && <SceneText scene={station.scene} />}</p>
        </div>
      ) : (
        <div className="hcard mt-3">
          <span className="hno" aria-hidden>{at + 1}</span>
          <span className="hread">{station.name}</span>
          <StationPicture station={station} className="!h-28" />
          <p className="hcap"><SceneText scene={station.scene} /></p>
        </div>
      )}

      <div className="card-soft px-4 py-4 mt-3 text-center">
        <Ar className="block text-3xl">
          {tokens.map((token, i) => (!walking || i < opened ? <span key={i}> {token} </span> : <span key={i} className="blank" role="img" aria-label="gizli kelime">&nbsp;</span>))}
        </Ar>
        {(!walking || whole) && <div className="mt-2"><Listen urls={[ayahUrl(surah, verse.number)]} label={`${verse.number}. ayeti dinle`} /></div>}
        {walking && !whole && (
          <div className="flex flex-wrap justify-center gap-2 mt-3">
            <button type="button" onClick={() => setOpened(n => n + 1)} className="chip">Bir kelime aç</button>
            {!hint && <button type="button" onClick={() => setHint(true)} className="chip"><Icon name="kandil" /> Sahneyi hatırlat</button>}
          </div>
        )}
      </div>

      <div className="sticky-foot mt-4">
        <div className="card p-2.5 shadow-lg flex gap-2">
          {!walking ? (
            <>
              <button type="button" disabled={at === 0} onClick={() => show(at - 1)} className="btn btn-soft btn-big" aria-label="Önceki durak"><Icon name="geri" /></button>
              <button type="button" onClick={() => (last ? startWalk() : show(at + 1))} className="btn btn-primary btn-big flex-1">{last ? "Şimdi yolu sen yürü" : "Sonraki durak"} <Icon name="ileri" /></button>
            </>
          ) : !whole ? (
            <button type="button" onClick={() => setOpened(tokens.length)} className="btn btn-primary btn-big flex-1">Okudum, ayeti aç</button>
          ) : (
            <>
              <button type="button" onClick={() => rate(false)} className="btn btn-gold btn-big flex-1">Takıldım</button>
              <button type="button" onClick={() => rate(true)} className="btn btn-primary btn-big flex-1">Hatırladım</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function StationPicture({ station, className = "" }: { station: Station; className?: string }) {
  return <span className={`hpic ${className}`} data-simge={station.picture.startsWith("art/") ? undefined : ""}><img src={stationPicture(station)} alt="" /></span>;
}
function SceneText({ scene }: { scene: string }) {
  return <>{sceneParts(scene).map((part, i) => (part.meaning ? <b key={i} className="hmean">{part.text}</b> : <span key={i}>{part.text}</span>))}</>;
}

/** Yolun küçük haritası; bütün duraklar ekrana sığar. */
function Trail({ stations, at, slips, done }: { stations: Station[]; at: number; slips: number[]; done: boolean }) {
  return (
    <ol className="flex items-center py-1" style={{ "--stop": `min(2.9rem, ${Math.floor(76 / stations.length)}vw)` } as CSSProperties} aria-label={done ? "Yürünen yol" : `${at + 1}. durak, toplam ${stations.length}`}>
      {stations.map((station, i) => (
        <li key={station.name} className={`flex items-center ${i ? "flex-1" : ""}`}>
          {i > 0 && <span className="stop-line" />}
          <span className="stop" title={station.name} data-state={slips.includes(i + 1) ? "slip" : done || i < at ? undefined : i === at ? "now" : "later"}><img src={stationPicture(station)} alt={station.name} /></span>
        </li>
      ))}
    </ol>
  );
}
