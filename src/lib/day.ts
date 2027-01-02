/** Takvim günü hesapları. Hepsi cihazın yerel saatine göredir; UTC kullanılsaydı gece çalışması bir önceki güne yazılırdı. */

const pad = (n: number) => String(n).padStart(2, "0");

export function dayOf(date: Date | string | number = new Date()): string {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parse(day: string): [number, number, number] {
  const [y, m, d] = day.split("-").map(Number);
  return [y, m - 1, d];
}

export function addDays(day: string, amount: number): string {
  const [y, m, d] = parse(day);
  return dayOf(new Date(y, m, d + amount));
}

/** Günün başlangıcı, kayıtlarda kullanılan ISO biçiminde. */
export function startOfDayIso(day: string): string {
  const [y, m, d] = parse(day);
  return new Date(y, m, d).toISOString();
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.UTC(...parse(to)) - Date.UTC(...parse(from))) / 86_400_000);
}
