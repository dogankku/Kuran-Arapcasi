// Hafıza yolu (mekân yöntemi): kısa surenin her ayeti, hayalde yürünen bir yolun durağına yerleştirilir.
// Sahnede yıldızlar arasındaki bölüm ayetin anlamıdır. Resim: public/capa/<ad>.svg ya da "art/<ad>" (public/art).
export type Station = { name: string; picture: string; scene: string };
export type MemoryPath = { place: string; stations: Station[] };
export const PATHS_BY_SURAH: Record<number, MemoryPath> = {
  1: {
    place: "Camiye yürüyüş",
    stations: [
      { name: "Kapı", picture: "door-handle", scene: "Kapının koluna dokunurken dilinde besmele: *Rahman ve Rahîm olan Allah'ın adıyla*." },
      { name: "Kubbe", picture: "indian-palace", scene: "İçeri girip başını kaldırdın; kubbede yıldızlar, dilinde *âlemlerin Rabbine hamd*." },
      { name: "Kandil", picture: "lantern-flame", scene: "Kubbeden sarkan kandil herkesi aydınlatıyor: *Rahman, Rahîm*." },
      { name: "Terazi", picture: "scales", scene: "Duvarda büyük bir terazi asılı: *hesap gününün sahibi*." },
      { name: "Seccade", picture: "kneeling", scene: "Seccadeye diz çöktün: *yalnız sana kulluk eder, yalnız senden yardım isteriz*." },
      { name: "Mihrap", picture: "arabic-door", scene: "Mihrap önünde bir yol gibi açıldı: *bizi dosdoğru yola ilet*." },
      { name: "Saf", picture: "three-friends", scene: "Sağında solunda saf tutanlar: *nimet verdiklerinin yolu*; gazaba uğrayanların ve sapanların değil." },
    ],
  },
  112: {
    place: "Evin dört köşesi",
    stations: [
      { name: "Kapı zili", picture: "ringing-bell", scene: "Zile tek parmağınla basarsın: *de ki, O Allah birdir*." },
      { name: "Direk", picture: "ionic-column", scene: "Salonun ortasında bütün evi tutan direk: *herkes O'na muhtaçtır*." },
      { name: "Bebek odası", picture: "baby-bottle", scene: "Bebek odası bomboş: *doğurmadı, doğurulmadı*." },
      { name: "Ayna", picture: "mirror-mirror", scene: "Aynada hiçbir eş görünmez: *O'nun dengi yoktur*." },
    ],
  },
  113: {
    place: "Gece bahçesi",
    stations: [
      { name: "Ufuk", picture: "sunrise", scene: "Bahçe kapısında durdun, ufuk yarılıyor: *sabahın Rabbine sığınırım*." },
      { name: "Çalılık", picture: "berry-bush", scene: "Çalıların arasında bir şeyler kıpırdıyor: *yarattıklarının kötülüğünden*." },
      { name: "Kuyu", picture: "well", scene: "Kuyunun ağzından karanlık taşıyor: *çöken karanlığın kötülüğünden*." },
      { name: "Düğümlü ip", picture: "knot", scene: "Ağaca asılı ipe birileri üflüyor: *düğümlere üfleyenlerin kötülüğünden*." },
      { name: "Komşu penceresi", picture: "window-bars", scene: "Parmaklığın ardında kıskanan iki göz: *haset edenin kötülüğünden*." },
    ],
  },
  114: {
    place: "Çarşı",
    stations: [
      { name: "Çarşı kapısı", picture: "open-gate", scene: "Kapıdan girip kalabalığa karıştın: *insanların Rabbine sığınırım*." },
      { name: "Saray", picture: "crown", scene: "Solda sarayın tacı parlıyor: *insanların hükümdarı*." },
      { name: "Minare", picture: "samara-mosque", scene: "Karşıda minare yükseliyor: *insanların ilahı*." },
      { name: "Dar sokak", picture: "street-light", scene: "Lambanın altında biri fısıldadı, dönünce kaçtı: *sinsi vesvesecinin kötülüğünden*." },
      { name: "Meydan", picture: "heart-inside", scene: "Fısıltı meydandakilerin içine yayıldı: *insanların göğüslerine vesvese verir*." },
      { name: "Çıkış", picture: "two-shadows", scene: "Çıkışta iki gölge bekliyor: *cinlerden ve insanlardan*." },
    ],
  },
  108: {
    place: "Nehir kenarı",
    stations: [
      { name: "Çağlayan", picture: "waterfall", scene: "Karşında taşıp duran bir su: *biz sana Kevser'i verdik*." },
      { name: "Çayır", picture: "ram-profile", scene: "Çayırda serili bir seccade, yanında bayramlık koç: *Rabbin için namaz kıl, kurban kes*." },
      { name: "Kuru ağaç", picture: "dead-wood", scene: "Kıyıda tepesi kopmuş kuru bir ağaç: *sonu kesik olan, sana kin besleyendir*." },
    ],
  },
  103: {
    place: "Saat kulesi",
    stations: [
      { name: "Kadran", picture: "clock-tower", scene: "Kule ikindiyi vuruyor: *asra yemin olsun*." },
      { name: "Kum saati", picture: "sands-of-time", scene: "Kapının yanındaki kum saati akıp gidiyor: *insan ziyandadır*." },
      { name: "Dört basamak", picture: "stairs", scene: "Kuleye dört basamakla çıkılır: *iman, iyi iş, hakkı tavsiye, sabrı tavsiye*." },
    ],
  },
  110: {
    place: "Şehrin kapısı",
    stations: [
      { name: "Sur kapısı", picture: "medieval-gate", scene: "Surun kapısı ardına kadar açıldı: *Allah'ın yardımı ve fetih geldiğinde*." },
      { name: "Meydan", picture: "rally-the-troops", scene: "Sancaklarla içeri akıyorlar: *insanların bölük bölük dine girdiğini gördüğünde*." },
      { name: "Mescit", picture: "prayer-beads", scene: "Meydanın sonunda bir tesbih: *Rabbini hamd ile tesbih et, bağışlanma dile*; O tövbeleri kabul eder." },
    ],
  },
  111: {
    place: "Alevli konak",
    stations: [
      { name: "Kapı", picture: "hand", scene: "Kapıyı çalan eller kuruyuveriyor: *Ebû Leheb'in iki eli kurusun*." },
      { name: "Kasa", picture: "chest", scene: "Salondaki dolu kasa işe yaramıyor: *malı da kazandığı da ona fayda vermedi*." },
      { name: "Ocak", picture: "fireplace", scene: "Ocağın alevi odaya taşıyor: *alevli ateşe girecek*." },
      { name: "Odunluk", picture: "axe-in-log", scene: "Arka kapıdan sırtında yükle bir kadın giriyor: *odun taşıyan karısı da*." },
      { name: "Askı", picture: "rope-coil", scene: "Askıda gerdanlık yerine bir halat: *boynunda hurma lifinden ip*." },
    ],
  },
  109: {
    place: "Yol ayrımı",
    stations: [
      { name: "Tabela", picture: "direction-sign", scene: "Tabelanın altında durup seslenirsin: *de ki, ey inkârcılar*." },
      { name: "Çatal", picture: "crossroad", scene: "Yol ikiye ayrılır, onların yoluna sapmazsın: *sizin taptığınıza ben tapmam*." },
      { name: "Dağ yolu", picture: "mountain-road", scene: "Onlar da senin yoluna gelmez: *siz de benim kulluk ettiğime kulluk etmezsiniz*." },
      { name: "Ayak izlerin", picture: "footsteps", scene: "Geriye bakarsın, izlerin o yola hiç sapmamış: *ben sizin taptıklarınıza tapacak değilim*." },
      { name: "Onların izleri", picture: "boot-prints", scene: "Onların izleri de değişmemiş: *siz de benim kulluk ettiğime kulluk edecek değilsiniz*." },
      { name: "İki kapı", picture: "saloon-doors", scene: "Yolun sonunda iki ayrı kapı: *sizin dininiz size, benim dinim bana*." },
    ],
  },
  106: {
    place: "Kervan yolu",
    stations: [
      { name: "Çadırlar", picture: "camping-tent", scene: "Çadırların önünde yola alışmış develer: *Kureyş'i alıştırdığı için*." },
      { name: "Kar ve güneş", picture: "snowing", scene: "Yolun bir ucunda kar, öbür ucunda güneş: *onları kış ve yaz yolculuğuna alıştırdığı için*." },
      { name: "Kâbe", picture: "art/kaaba", scene: "Yolun sonunda Kâbe: *bu evin Rabbine kulluk etsinler*." },
      { name: "Sofra", picture: "hot-meal", scene: "Kâbe'nin gölgesinde kurulu sofra: *onları açlıktan doyurdu, korkudan güvene kavuşturdu*." },
    ],
  },
  105: {
    place: "Mekke vadisi",
    stations: [
      { name: "Vadinin ağzı", picture: "elephant", scene: "Vadinin ağzında dev ayak izleri: *Rabbin fil sahiplerine ne yaptı, görmedin mi?*" },
      { name: "Yerdeki plan", picture: "paper-bag-crumpled", scene: "Yerde buruşturulmuş bir savaş planı: *tuzaklarını boşa çıkarmadı mı?*" },
      { name: "Gökyüzü", picture: "raven", scene: "Başını kaldırdın, gök kuştan kararmış: *üzerlerine sürü sürü kuş gönderdi*." },
      { name: "Yamaç", picture: "falling-rocks", scene: "Yamaçtan taş yağıyor: *pişmiş çamurdan taşlar atıyorlardı*." },
      { name: "Tarla", picture: "wheat", scene: "Geride çiğnenmiş bir tarla: *onları yenmiş ekin gibi yaptı*." },
    ],
  },
  107: {
    place: "Mahalle",
    stations: [
      { name: "Köşe başı", picture: "cross-mark", scene: "Duvardaki yazının üstü çizilmiş: *dini yalanlayanı gördün mü?*" },
      { name: "İlk kapı", picture: "push", scene: "Kapıdan bir çocuk itiliyor: *yetimi itip kakan işte odur*." },
      { name: "İkinci kapı", picture: "open-palm", scene: "Uzanan avuç boş kalıyor: *yoksulu doyurmaya teşvik etmez*." },
      { name: "Cami avlusu", picture: "hazard-sign", scene: "Avlunun girişinde uyarı levhası: *yazıklar olsun o namaz kılanlara*." },
      { name: "Saf", picture: "watch", scene: "Safta gözü hep saatinde: *onlar namazlarından gafildir*." },
      { name: "Vitrin", picture: "mirror-mirror", scene: "Camda kendine bakıp duruyor: *onlar gösteriş yaparlar*." },
      { name: "Komşu kapısı", picture: "salt-shaker", scene: "Tuz istenince kapı kapanıyor: *en küçük yardımı bile engellerler*." },
    ],
  },
};
