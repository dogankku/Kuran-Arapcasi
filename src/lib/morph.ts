// Kur'an metnindeki çözümleme kodlarını (Quranic Arabic Corpus) Türkçe dil bilgisi terimlerine çevirir.
// Kodlar public/quran/{sure}.json dosyalarındadır: "ٱلْ=p,DET+كِتَٰبُ=N,M,NOM"

export type WordPart = { form: string; label: string; detail?: string };

const PERSON: Record<string, string> = {
  "1S": "ben", "1P": "biz",
  "2MS": "sen (erkek)", "2FS": "sen (kadın)", "2D": "siz ikiniz", "2MD": "siz ikiniz", "2FD": "siz ikiniz",
  "2MP": "siz", "2FP": "siz (kadınlar)",
  "3MS": "o (eril)", "3FS": "o (dişil)", "3D": "o ikisi", "3MD": "o ikisi", "3FD": "o ikisi (dişil)",
  "3MP": "onlar", "3FP": "onlar (dişil)",
};
/** Ekli zamirin isim, fiil ve harf sonundaki anlamı */
const OWNER: Record<string, string> = {
  "1S": "benim", "1P": "bizim", "2MS": "senin", "2FS": "senin (kadın)", "2D": "ikinizin", "2MP": "sizin", "2FP": "sizin (kadınlar)",
  "3MS": "onun", "3FS": "onun (dişil)", "3D": "ikisinin", "3MP": "onların", "3FP": "onların (dişil)",
};
const OBJECT: Record<string, string> = {
  "1S": "beni / bana", "1P": "bizi / bize", "2MS": "seni / sana", "2FS": "seni / sana (kadın)", "2D": "ikinizi", "2MP": "sizi / size", "2FP": "sizi / size (kadınlar)",
  "3MS": "onu / ona", "3FS": "onu / ona (dişil)", "3D": "ikisini", "3MP": "onları / onlara", "3FP": "onları / onlara (dişil)",
};
export const personLabel = (code: string): string => PERSON[code] ?? code;

const PREFIX: Record<string, string> = {
  CONJ: "bağlaç", REM: "yeni cümleye başlatan bağlaç", DET: "belirlilik takısı", P: "harf-i cer",
  EMPH: "pekiştirme: elbette", INTG: "soru: mi?", VOC: "seslenme: ey", RSLT: "cevap: o hâlde",
  ATT: "dikkat çekme: işte", PRP: "amaç: -sin diye", CIRC: "hâl: -iken", SUP: "pekiştiren ek harf",
  FUT: "gelecek: -ecek", CAUS: "sebep: bu yüzden", IMPV: "emir: -sin", EQ: "eşitleme: ister… ister…", COM: "birliktelik: ile",
};
const PARTICLE: Record<string, string> = {
  P: "harf-i cer", CONJ: "bağlaç", NEG: "olumsuzluk", ACC: "إِنَّ grubundan (ismi üstünlü yapar)", COND: "şart edatı",
  SUB: "bağlayıcı: -me / -diği", RES: "sınırlama: ancak", EXP: "istisna: hariç", CERT: "kesinlik / yakınlık: gerçekten",
  PRO: "yasaklama: -me!", PREV: "sınırlayan مَا: ancak", RET: "aksine, bilakis", INTG: "soru edatı", EXL: "ayrıntı: -e gelince",
  AMD: "düzeltme: fakat", ANS: "cevap edatı", INC: "söze başlatan edat", INT: "açıklama: yani, diye", FUT: "gelecek: ileride",
  EXH: "teşvik / kınama: keşke, değil miydi", SUR: "birdenbire: bir de bakarsın", ATT: "dikkat çekme: iyi bilin ki",
  AVR: "reddetme: hayır, asla", INL: "hurûf-ı mukattaa (sure başı harfleri)", SUP: "pekiştiren ek harf",
};
const FORM: Record<string, string> = Object.fromEntries(
  ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"].map((roman, i) => [`F${i + 1}`, `${roman}. bab`]),
);
const CASE: Record<string, string> = { NOM: "merfû (ötreli hâl)", ACC: "mansup (üstünlü hâl)", GEN: "mecrur (esreli hâl)" };
const GENDER: Record<string, string> = {
  M: "eril", F: "dişil", MS: "eril, tekil", FS: "dişil, tekil", MP: "eril, çoğul", FP: "dişil, çoğul",
  MD: "eril, ikil", FD: "dişil, ikil", P: "çoğul", D: "ikil",
};
const NOUN: [string, string][] = [
  ["PN", "özel isim"], ["REL", "ism-i mevsûl (o ki, olan)"], ["DEM", "işaret ismi"], ["INTG", "soru ismi"], ["COND", "şart ismi"],
  ["ACT_PCPL", "ism-i fâil (yapan)"], ["PASS_PCPL", "ism-i mef'ûl (yapılan)"], ["VN", "mastar"], ["T", "zaman zarfı"], ["LOC", "yer zarfı"],
];

const find = (flags: string[], table: Record<string, string>) => flags.find(flag => flag in table);
const join = (list: (string | undefined | false)[]) => list.filter(Boolean).join(" · ");

function describeNoun(flags: string[], first: boolean): { label: string; detail?: string } {
  if (flags.includes("PRON")) {
    const person = find(flags, PERSON);
    return { label: `zamir: ${person ? PERSON[person] : ""}`.replace(/: $/, "") };
  }
  const base = NOUN.find(([flag]) => flags.includes(flag))?.[1];
  const adjective = flags.includes("ADJ");
  const grade = find(flags, GENDER);
  const state = find(flags, CASE);
  const plainDemonstrative = flags.includes("DEM") || flags.includes("REL");
  void first;
  return {
    label: join([base ?? (adjective ? "sıfat" : "isim"), base && adjective && "sıfat görevinde", find(flags, FORM) && FORM[find(flags, FORM)!] !== "I. bab" && FORM[find(flags, FORM)!]]),
    detail: join([grade && GENDER[grade], !plainDemonstrative && state && CASE[state], flags.includes("INDEF") && "belirsiz"]) || undefined,
  };
}

function describeVerb(flags: string[]): { label: string; detail?: string } {
  const tense = flags.includes("PERF") ? "mâzî (geçmiş)" : flags.includes("IMPV") ? "emir" : "muzari (geniş / şimdiki)";
  const person = find(flags, PERSON);
  const mood = flags.includes("SUBJ") ? "mansup" : flags.includes("JUS") ? "meczum" : undefined;
  const form = find(flags, FORM);
  return {
    label: join([`fiil: ${tense}`, person && PERSON[person]]),
    detail: join([form && FORM[form], flags.includes("PASS") && "edilgen (yapılan)", mood]) || undefined,
  };
}

/** Kelimenin parçaları: önek, gövde, sonek. */
export function describeParts(text: string, code: string): WordPart[] {
  const segments = code.split("+").map(segment => {
    const at = segment.indexOf("=");
    const [kind, ...flags] = (at < 0 ? segment : segment.slice(at + 1)).split(",");
    return { form: at < 0 ? text : segment.slice(0, at), kind, flags };
  });
  const verb = segments.find(s => s.kind === "V");
  const demonstrative = segments.some(s => s.kind === "N" && s.flags.includes("DEM"));
  const host = segments.find(s => s.kind === "V" || s.kind === "N" || s.kind === "P");
  const out: WordPart[] = [];
  for (const { form, kind, flags } of segments) {
    if (kind === "s" && flags[0] === "PRON") {
      const person = flags[1] ?? "";
      if (verb?.flags.includes(person)) {
        // Fiilin kendi kişi eki (كَفَرُ + وا): ayrı parça değil, fiilin özne ekidir
        out.push({ form, label: `özne eki: ${PERSON[person] ?? person}` });
      } else if (host?.kind === "N") out.push({ form, label: `ek zamir: ${OWNER[person] ?? person}` });
      else out.push({ form, label: `ek zamir: ${OBJECT[person] ?? person}` });
    } else if (kind === "s") {
      if (demonstrative && (flags[0] === "DIST" || flags[0] === "ADDR")) {
        const last = out[out.length - 1]; // ذَٰ + لِ + كَ tek bir işaret ismidir
        if (last) last.form += form;
        continue;
      }
      out.push({ form, label: flags[0] === "EMPH" ? "pekiştirme nûnu: mutlaka" : flags[0] === "VOC" ? "seslenme eki" : flags[0] === "ATT" ? "seslenme parçası" : "ek" });
    } else if (kind === "p") {
      if (flags[0] === "ATT" && demonstrative) { out.push({ form, label: "" }); continue; }
      const oath = flags[0] === "P" && /^[وت]/.test(form);
      out.push({ form, label: oath ? "yemin: andolsun" : PREFIX[flags[0]] ?? "önek" });
    } else {
      const described = kind === "V" ? describeVerb(flags) : kind === "N" ? describeNoun(flags, out.length === 0) : { label: PARTICLE[flags[0]] ?? "harf (edat)" };
      const last = out[out.length - 1];
      if (last && last.label === "" && demonstrative) out[out.length - 1] = { form: last.form + form, ...described }; // هَٰ + ذَا
      else out.push({ form, ...described });
    }
  }
  return out.filter(part => part.label);
}
