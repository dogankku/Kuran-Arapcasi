"use client";
// Harfi parmakla ya da fareyle çizme: soluk kılavuzun üzerinden geçilir, çizim kılavuzla karşılaştırılır.
import { useCallback, useEffect, useRef, useState } from "react";

const SIZE = 300;
type Point = { x: number; y: number };
type Verdict = "" | "iyi" | "eksik" | "tasti";
const TEXT: Record<Verdict, string> = {
  "": "Önce gövdeyi, sonra noktaları çiz.",
  iyi: "Çok güzel, harf tamam.",
  eksik: "Devam et: harfin her yerinden geç, noktaları unutma.",
  tasti: "Çizgiden çok taştı. Sil ve yavaşça yeniden dene.",
};

/** Harfi kutuya sığdırıp ortalar; `spread` verilirse çevresine pay bırakarak kalınlaştırır. */
function paintGlyph(ctx: CanvasRenderingContext2D, char: string, color: string, spread = 0) {
  ctx.font = "200px Amiri";
  const first = ctx.measureText(char);
  const width = first.actualBoundingBoxLeft + first.actualBoundingBoxRight;
  const height = first.actualBoundingBoxAscent + first.actualBoundingBoxDescent;
  const scale = Math.min((SIZE * 0.66) / Math.max(width, 1), (SIZE * 0.66) / Math.max(height, 1), 2.2);
  ctx.font = `${200 * scale}px Amiri`;
  const m = ctx.measureText(char);
  const x = (SIZE - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft)) / 2;
  const y = (SIZE + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  ctx.fillStyle = color;
  ctx.fillText(char, x, y);
  if (spread) { ctx.strokeStyle = color; ctx.lineWidth = spread; ctx.lineJoin = "round"; ctx.strokeText(char, x, y); }
}
function paintStrokes(ctx: CanvasRenderingContext2D, strokes: Point[][], color: string, width: number) {
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round";
  for (const stroke of strokes) {
    ctx.beginPath();
    if (stroke.length === 1) { ctx.arc(stroke[0].x, stroke[0].y, width / 2, 0, Math.PI * 2); ctx.fill(); continue; }
    stroke.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  }
}
/** Çizilen alanı siyah-beyaz bir dizi olarak verir (küçük ölçekte, hızlı karşılaştırma için). */
function maskOf(paint: (ctx: CanvasRenderingContext2D) => void): boolean[] {
  const small = 100;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = small;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.scale(small / SIZE, small / SIZE);
  paint(ctx);
  const { data } = ctx.getImageData(0, 0, small, small);
  return Array.from({ length: small * small }, (_, i) => data[i * 4 + 3] > 90);
}
function judge(char: string, strokes: Point[][]): Verdict {
  const glyph = maskOf(ctx => paintGlyph(ctx, char, "#000"));
  const around = maskOf(ctx => paintGlyph(ctx, char, "#000", 34));
  const wide = maskOf(ctx => paintStrokes(ctx, strokes, "#000", 30));
  const thin = maskOf(ctx => paintStrokes(ctx, strokes, "#000", 8));
  const share = (own: boolean[], test: (i: number) => boolean) => { const at = own.flatMap((on, i) => (on ? [i] : [])); return at.length ? at.filter(test).length / at.length : 0; };
  if (share(thin, i => !around[i]) > 0.3) return "tasti";
  return share(glyph, i => wide[i]) >= 0.85 ? "iyi" : "eksik";
}

export function TracePad({ char, name }: { char: string; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Point[][]>([]);
  const drawing = useRef(false);
  const [verdict, setVerdict] = useState<Verdict>("");
  const [guide, setGuide] = useState(true);

  const draw = useCallback(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const style = getComputedStyle(document.documentElement);
    const ratio = canvas.current!.width / SIZE;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    if (guide) paintGlyph(ctx, char, style.getPropertyValue("--color-line"));
    paintStrokes(ctx, strokes.current, style.getPropertyValue("--color-leaf"), 15);
  }, [char, guide]);

  useEffect(() => { strokes.current = []; setVerdict(""); }, [char]);
  useEffect(() => {
    if (canvas.current) canvas.current.width = canvas.current.height = SIZE * Math.min(3, window.devicePixelRatio || 1);
    draw();
    document.fonts.load("200px Amiri", char).then(draw, () => { /* yazı tipi gelmezse cihazın harfi çizilir */ });
  }, [draw, char]);

  const point = (event: React.PointerEvent): Point => {
    const box = canvas.current!.getBoundingClientRect();
    return { x: ((event.clientX - box.left) / box.width) * SIZE, y: ((event.clientY - box.top) / box.height) * SIZE };
  };
  const down = (event: React.PointerEvent) => {
    event.preventDefault();
    canvas.current?.setPointerCapture(event.pointerId);
    drawing.current = true;
    strokes.current.push([point(event)]);
    draw();
  };
  const move = (event: React.PointerEvent) => { if (drawing.current) { strokes.current[strokes.current.length - 1].push(point(event)); draw(); } };
  const up = () => { if (drawing.current) { drawing.current = false; setVerdict(judge(char, strokes.current)); } };
  const clear = () => { strokes.current = []; setVerdict(""); draw(); };

  return (
    <div className="card-soft p-3.5">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="font-semibold">Parmağınla yaz</span>
        <span className="flex gap-1.5">
          <button type="button" aria-pressed={!guide} onClick={() => setGuide(on => !on)} className="chip">{guide ? "Kılavuzu gizle" : "Kılavuzu göster"}</button>
          <button type="button" onClick={clear} className="chip">Sil</button>
        </span>
      </div>
      <canvas ref={canvas} role="img" aria-label={`${name} harfini çizme alanı`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        className="block mx-auto w-full max-w-[19rem] aspect-square rounded-2xl bg-paper border border-line cursor-crosshair" style={{ touchAction: "none" }} />
      <p role="status" className={`text-center text-sm mt-2 ${verdict === "iyi" ? "text-leaf font-semibold" : verdict === "tasti" ? "text-brick-dark" : "text-muted"}`}>{TEXT[verdict]}</p>
    </div>
  );
}
