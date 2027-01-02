// Hocanın sözleri: karşılama, değerlendirme ve ders sonu. Hepsi öğrencinin kendi kaydına dayanır.
import type { ProgressMap } from "@/data/types";
import { SENTENCE_WORDS } from "@/data/generated/sentenceWords";
import { surahs } from "@/data/surahs";
import { dueWords, isStudied } from "@/lib/learning";
import { GROUP_INFO, groupTitle } from "@/lib/anchors";
import { SKILL_INFO, anchorRates, topConfusions, weakAnchor, type Habits, type Profile } from "@/lib/habits";
import { canContrast, studiedMistakes } from "@/lib/drills";
import { confusionLabel, daysAway, holdReason, isReturning, planBudget, slippingWords } from "@/lib/plan";
import { UNDERSTANDING_UNLOCK, lessonById, nextSteps, understandingUnlocked, type TutorState } from "@/lib/tutor";

type Input = { name: string; state: TutorState; progress: ProgressMap; habits: Habits; profile: Profile };

const percentOf = (x: number) => `%${Math.round(x * 100)}`;
const lower = (x: string) => x.toLocaleLowerCase("tr-TR");
const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}.00`;

export function greetingOf(name: string, now: Date = new Date()): string {
  const hour = now.getHours();
  const hello = hour >= 5 && hour < 11 ? "Hayırlı sabahlar" : hour < 18 && hour >= 11 ? "Hayırlı günler" : hour >= 18 && hour < 23 ? "Hayırlı akşamlar" : "Hayırlı geceler";
  return name.trim() ? `${hello}, ${name.trim()}` : hello;
}

/** Kelimelerinin çoğu öğrenilmiş ama henüz bitmemiş kısa sure */
function nearSurah(progress: ProgressMap): string | null {
  const shares = surahs.map(s => {
    const ids = SENTENCE_WORDS[`q${s.id}`] ?? [];
    return { name: s.name, share: ids.length ? ids.filter(id => progress[id]?.known).length / ids.length : 0 };
  }).filter(s => s.share >= 0.5 && s.share < 0.95).sort((a, b) => b.share - a.share);
  return shares[0] ? `${shares[0].name} suresindeki kelimelerin ${percentOf(shares[0].share)} kadarını artık biliyorsun.` : null;
}

/** Günün tek sözü: öğrencinin durumunda en önemli olan şey. */
export function insightOf({ state, progress, habits, profile }: Input): string {
  if (isReturning(state, profile)) {
    const due = dueWords(progress).length;
    return `${daysAway(state, profile)} gün ara vermişsin, olur böyle şeyler. ${due > 20 ? `${due} kelimenin tekrarı birikmiş; hepsi bir günde bitmez, bugün hafif bir başlangıç yapıyoruz.` : "Bugün hafif bir dersle kaldığımız yerden sürdürüyoruz."}`;
  }
  if (!state.sessions && !profile.total) return "İlk dersin hazır. Çalıştıkça seni tanıyacağım: nerede zorlandığına, ne zaman ve ne kadar çalıştığına göre dersi ayarlayacağım.";
  if (profile.recall !== null && profile.recall < 0.7) return `Tekrarlarda kelimelerin ${percentOf(profile.recall)} kadarını hatırlıyorsun. Tekrar aralarını kısalttım, yeni kelimeyi azalttım.`;
  if (profile.hasty) return "Yanlışlarının çoğunu iki saniyeden kısa sürede vermişsin. Acele etme: önce kelimeyi içinden oku, sonra seç.";
  const pair = topConfusions(habits, 1).filter(canContrast)[0];
  if (pair) return `${confusionLabel(pair)} birbirine karışıyor. Bugün ikisini yan yana çalışacağız.`;
  const slipping = slippingWords(progress, habits);
  if (slipping.length >= 2) return `${slipping.slice(0, 2).map(w => w.arabic).join(" ve ")}${slipping.length > 2 ? ` gibi ${slipping.length} kelime` : ""} tekrar tekrar kaçıyor. Bugün hafıza çapalarını tazeleyeceğiz; istersen kendi sahneni kur.`;
  if (profile.finishRate !== null && profile.finishRate < 0.5) return `Son derslerin çoğu yarım kaldı. Bugünkü dersi ${profile.minutes} dakikaya indirdim; kısa ama bitmiş ders daha iyidir.`;
  if (profile.ready && profile.weakest) return `Şu an en çok “${lower(SKILL_INFO[profile.weakest.skill].title)}” konusunda zorlanıyorsun (${percentOf(profile.weakest.accuracy)}). Bugünkü derse bunun için ayrı bir bölüm koydum.`;
  if (!understandingUnlocked(state)) return `“${lessonById[UNDERSTANDING_UNLOCK].title}” dersini bitirince kelime ve gramer dersleri de açılacak.`;
  // Sorun yoksa: ilerlemeyi gösteren sözlerden, her gün bir başkası
  const weak = studiedMistakes(state)[0];
  const next = nextSteps(state, progress, "anlama", 1)[0] ?? nextSteps(state, progress, "okuma", 1)[0];
  const words = [
    nearSurah(progress),
    weak && `En çok yanlış yaptığın konu: ${weak.label}. Doğrusu oturana kadar ara ara soracağım.`,
    profile.ready && profile.rising && `“${SKILL_INFO[profile.rising.skill].title}” son günlerde belirgin ilerledi. Böyle devam.`,
    profile.activeDays >= 7 && `Son iki haftada ${profile.activeDays} gün çalıştın. Kalıcı öğrenme tam da böyle olur.`,
    next && `Sıradaki dersimiz: ${next.title}.`,
    profile.ready && profile.strongest && `“${SKILL_INFO[profile.strongest.skill].title}” artık sağlam (${percentOf(profile.strongest.accuracy)}). Yeni konuya geçebiliriz.`,
  ].filter((x): x is string => !!x);
  return words[Math.floor(Date.now() / 86_400_000) % Math.max(1, words.length)] ?? "Bugünkü dersin hazır.";
}

export type Decision = { title: string; text: string };

/** Programda öğrenciye göre yapılan ayarlar ve nedenleri */
export function decisionsOf({ state, progress, habits, profile }: Input): Decision[] {
  const out: Decision[] = [];
  const minutes = planBudget(state, habits, profile);
  out.push({
    title: `Günlük ders: ${minutes} dakika`,
    text: !habits.auto ? "Bu süreyi sen seçtin. “Hoca belirlesin” dersen alışkanlığına göre ayarlarım."
      : profile.averageMinutes === null || profile.finishRate === null ? "Üç gün çalışınca, gerçekten ayırabildiğin süreye göre ayarlayacağım."
      : `Çalıştığın günlerde ortalama ${Math.max(1, Math.round(profile.averageMinutes))} dakika ayırıyorsun; derslerin ${profile.finishRate >= 0.95 ? "hepsini bitiriyorsun" : profile.finishRate >= 0.8 ? "çoğunu bitiriyorsun" : `${percentOf(profile.finishRate)} kadarını bitiriyorsun, onun için kısa tuttum`}.`,
  });
  if (Math.abs(profile.tempo - 1) >= 0.15) {
    out.push({
      title: profile.tempo < 1 ? "Ders hızı: çabuk" : "Ders hızı: acelesiz",
      text: profile.tempo < 1 ? "Dersleri olağandan çabuk bitiriyorsun; aynı süreye daha çok konu koyuyorum." : "Konuların üzerinde duruyorsun; aynı süreye daha az konu koyuyorum, acele etmene gerek yok.",
    });
  }
  const hold = holdReason(progress, profile, minutes);
  const studied = Object.values(progress).some(isStudied);
  if (studied) {
    out.push({
      title: hold ? "Yeni kelime: ara verildi" : `Derste en çok ${profile.newWords} yeni kelime`,
      text: hold ?? (profile.newWords <= 4 ? "Yeni kelimeleri unutuyorsun; az ama kalıcı olsun."
        : profile.newWords >= 9 ? "Kelimeler sende kolay yerleşiyor; dersleri bölmeden veriyorum." : "Kelimelerdeki doğru oranına uygun hız."),
    });
    const change = Math.round((profile.memory - 1) * 100);
    out.push({
      title: change === 0 ? "Tekrar araları: olağan" : change < 0 ? `Tekrar araları %${-change} kısaldı` : `Tekrar araları %${change} uzadı`,
      text: profile.recall === null ? "Tekrar günü gelen 10 kelimeyi cevaplayınca aralıkları senin hafızana göre ayarlayacağım."
        : `Tekrar günü gelen kelimelerin ${percentOf(profile.recall)} kadarını hatırlıyorsun${change < 0 ? "; unutmadan soruyorum" : change > 0 ? "; aynı kelimeyi boşuna sormuyorum" : ""}.`,
    });
  }
  if (profile.ready && profile.focus) {
    out.push({
      title: `Her derste: ${lower(SKILL_INFO[profile.focus.skill].title)}`,
      text: `${percentOf(profile.focus.accuracy)} ile en geride kalan becerin. Kelime sorularında da bu türe ağırlık veriyorum.`,
    });
  }
  const weak = weakAnchor(habits);
  const rates = anchorRates(habits);
  if (weak) {
    out.push({
      title: "Zayıf kalan çapaların var",
      text: `${groupTitle(weak.group)} hatırladığın kelimelerin ${percentOf(weak.rate)} kadarı kalıyor; ${GROUP_INFO[weak.best.group].how} hatırladıklarında bu ${percentOf(weak.best.rate)}. Çapa tazelerken önce zayıf kalanları seçiyorum.`,
    });
  } else if (rates.length >= 2) {
    out.push({ title: "Hafıza çapaların tutuyor", text: `En iyi ${GROUP_INFO[rates[0].group].how} hatırlıyorsun (${percentOf(rates[0].rate)}).` });
  }
  const pairs = topConfusions(habits, 3).filter(canContrast);
  if (pairs.length) out.push({ title: "Yan yana çalışılacaklar", text: `${pairs.map(confusionLabel).join(", ")}.` });
  return out;
}

/** Karnenin başındaki kısa değerlendirme */
export function verdictOf({ profile }: Input): string {
  if (!profile.ready) return `Seni tanımam için biraz daha cevap gerekiyor: ${profile.total}/30. Dersleri yaptıkça burada neyi iyi bildiğini ve nerede zorlandığını göreceksin.`;
  const parts: string[] = [];
  if (profile.strongest) parts.push(`En sağlam yanın ${lower(SKILL_INFO[profile.strongest.skill].title)} (${percentOf(profile.strongest.accuracy)}).`);
  if (profile.focus && profile.focus.skill !== profile.strongest?.skill) parts.push(`Üzerinde çalışacağımız yer ${lower(SKILL_INFO[profile.focus.skill].title)} (${percentOf(profile.focus.accuracy)}).`);
  if (profile.rising) parts.push(`${SKILL_INFO[profile.rising.skill].title} son günlerde yükseliyor.`);
  parts.push(profile.activeDays >= 10 ? "Çalışma düzenin çok iyi."
    : profile.activeDays >= 5 ? "Düzenin fena değil; arada boş geçen günlerde beş dakika bile yeter." : "Uzun ve seyrek çalışmaktansa her gün beş on dakika daha çok kazandırır.");
  return parts.join(" ");
}

export function habitFacts({ profile }: Input): { label: string; value: string }[] {
  const facts = [{ label: "Son 14 günde", value: `${profile.activeDays} gün çalıştın` }];
  if (profile.usualHour !== null) facts.push({ label: "Genelde", value: `${hourLabel(profile.usualHour)}–${hourLabel((profile.usualHour + 2) % 24)} arası` });
  if (profile.averageMinutes !== null) facts.push({ label: "Günlük ortalama", value: `${Math.max(1, Math.round(profile.averageMinutes))} dakika` });
  if (profile.finishRate !== null) facts.push({ label: "Biten dersler", value: percentOf(profile.finishRate) });
  if (profile.recall !== null) facts.push({ label: "Tekrarda hatırlama", value: percentOf(profile.recall) });
  return facts;
}

/** Değerlendirmenin paylaşılabilir hâli (gerçek bir hocaya ya da aileye göstermek için) */
export function reportText(input: Input): string {
  const { name, state, progress, profile } = input;
  const skills = profile.skills.filter(s => s.level !== "yeni").map(s => `• ${SKILL_INFO[s.skill].title}: ${percentOf(s.accuracy)}`);
  const weak = studiedMistakes(state).slice(0, 6).map(m => m.label);
  return [
    `Kur'an Arapçası değerlendirmesi${name.trim() ? ` · ${name.trim()}` : ""} · ${new Date().toLocaleDateString("tr-TR")}`,
    verdictOf(input),
    ...skills,
    `Öğrenilen kelime: ${Object.values(progress).filter(p => p.known).length}`,
    ...habitFacts(input).map(f => `${f.label}: ${f.value}`),
    ...anchorRates(input.habits).map(x => `${groupTitle(x.group)} hatırlama: ${percentOf(x.rate)}`),
    weak.length ? `Zorlandıkları: ${weak.join(" · ")}` : "",
  ].filter(Boolean).join("\n");
}

/** Ders sonu değerlendirmesi */
export function afterSession({ score, wrongLabels, tomorrow, minutes }: { score: number; wrongLabels: string[]; tomorrow: number; minutes: number }): string {
  const pct = Math.round(score * 100);
  const weak = [...new Set(wrongLabels)].slice(0, 3).join(" · ");
  const next = tomorrow ? `Yarın ${tomorrow} kelimenin tekrarı var.` : "Yarın kısa bir tekrarla bugünküleri yerleştireceğiz.";
  const spent = minutes >= 1 ? `${Math.round(minutes)} dakika çalıştın. ` : "";
  if (pct >= 90) return `${spent}%${pct} doğru, çok güzel. ${next}`;
  if (pct >= 70) return `${spent}%${pct} doğru. ${weak ? `Biraz daha çalışacağımız konular: ${weak}. ` : ""}${next}`;
  return `${spent}%${pct} doğru. ${weak ? `Bu konular tekrar istiyor: ${weak}. ` : ""}Hepsi eksik listende; yarın yeniden önüne getireceğim.`;
}
