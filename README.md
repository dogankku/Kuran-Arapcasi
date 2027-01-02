# Ayet Hafızası

Kur'an Arapçasını harften ayete öğreten, Türkçe, ücretsiz ve üyeliksiz bir site.
Yayında: https://dogankku.github.io/Kuran-Arapcasi/

| Bölüm | İçerik |
| --- | --- |
| Bugün | Hocanın öğrenciye göre kurduğu günlük ders, yarım kalan derse devam, seviye testi, yol haritası |
| Kelimeler | 686 kelime (86 ders), aralıklı tekrar, test, sözlük |
| Gramer | 52 konu, 15 kelime kalıbı; bütün örnekler Kur'an'dan |
| Kur'an | 114 sure: kelime takipli dinleme, Türkçe kelime anlamı ve çözümleme, "Ben okuyayım"; anlayabileceğin ayetler, 12 kısa sure kelime kelime, 42 ayet analizi |
| İlerleme | Hocanın değerlendirmesi, çalışma düzeni, takvim hatırlatması, anlama oranı, kademeler, ayarlar, yedek |

## Hoca nasıl karar verir?

Yapay zekâ servisi değildir; kuralları bu depodadır ve hepsi öğrencinin cihazında çalışır.

- `src/lib/habits.ts` her cevabın becerisini, doğruluğunu ve süresini; derslerin saatini, süresini ve bitip bitmediğini; karıştırılan harf, kelime ve kuralları kaydeder. Bunlardan profil çıkarır.
- `src/lib/plan.ts` profile göre günün dersini kurar: tekrarlar, karıştırılanlar, zorlanılan konular, yeni ders, zayıf beceri çalışması, günün ayeti. Her bölümün nedeni yazılır.
- `src/lib/drills.ts` soruları üretir, zayıf beceriye ağırlık verir, yanlış soruyu başka biçimde yeniden sorar.
- `src/lib/coach.ts` karşılama, değerlendirme ve ders sonu sözleri.
- `npm run benzetim` beş farklı öğrenciyi altı hafta çalıştırıp planın nasıl değiştiğini yazar. Eşikleri değiştirirsen önce buna bak.

## Çalıştırma

Node 22.18 ya da üstü gerekir.

```
npm ci
npm run dev        # http://localhost:3000
npm run check      # veri denetimi: alıntılar, sorular, ses yerleri, günlük plan
npm run benzetim   # hocanın farklı öğrencilere nasıl uyduğunu dener
npm run build      # out/ klasörüne statik site
```

`main` dalına gönderilen her değişiklik GitHub Actions ile denetlenir, derlenir ve `gh-pages` dalından yayınlanır. Veri denetimi hata bulursa site yayınlanmaz.

## Tarayıcıdan güncelleme

Git kullanmadan: bu klasörün içindekileri `yukle.zip` adıyla sıkıştır (`node_modules`, `.next`, `out` hariç; en fazla 25 MB) ve GitHub'da deponun ana sayfasına "Upload files" ile yükle. İş akışı paketi açar, eski dosyaların yerine koyar, denetler ve yayınlar. `.github` klasörü paketten güncellenmez.

## Klasörler

- `src/data/` içerik: kelimeler, gramer, ayet analizleri, okuma dersleri
- `src/data/generated/` betikle üretilen dosyalar: sıklık, ders sırası, ses yerleri, alıştırma örnekleri (elle değiştirilmez)
- `src/lib/` mantık: hoca, öğrenme, sorular, ses, çözümleme, kayıt, görünüm
- `src/components/` ekranlar
- `public/quran/` sure metinleri ve kelime çözümlemeleri; `public/art/` kelime resimleri
- `assets/cards/` resimlerin kesildiği ilk kartlar (yayınlanmaz)
- `scripts/` veri üretimi ve denetimi

## Kelime eklemek

1. Kelimeyi `src/data/words.ts` dosyasına yeni bir numarayla ekle. Örnek ayet, `scripts/reference/quran-simple.txt` metninden harfi harfine alınmalı.
2. `scripts/vocab-lemmas.json` dosyasında kelimeyi sözlük maddesine bağla (`"كِتاب/N"` gibi; maddeler `public/quran/sozluk.json` içindedir).
3. `npm run data` ders sırasını, sıklığı ve sesleri yeniden üretir; `npm run check` denetler.

## Dış servisler

Metin, çözümleme, dersler ve yazı tipleri siteyle birlikte gelir ve bir kez açıldıktan sonra internetsiz de çalışır (`public/sw.js`). Şunlar çalışırken dışarıdan alınır; erişilemezse yalnız o özellik eksik kalır:

- Quran.com: kelime ve ayet kayıtları, kelime zamanlaması, Türkçe kelime anlamları
- Islamic Network / Al Quran Cloud: ayet kayıtları, Diyanet meali
- tilawa.dev: "Ben okuyayım" modeli (yaklaşık 42 MB, `@tilawa/core` sürümüne bağlı)

## Kaynaklar ve lisanslar

- Kur'an metni: [Tanzil](https://tanzil.net) (CC BY 3.0; metin değiştirilemez, kaynak ve bağlantı gösterilir)
- Çözümleme: [Quranic Arabic Corpus](https://corpus.quran.com), Kais Dukes (GNU GPL), [mustafa0x/quran-morphology](https://github.com/mustafa0x/quran-morphology) düzenlemesiyle. GPL, bu veriden üretilen dosyaların kaynağının da açık kalmasını ister; depo açık olduğu sürece sorun yoktur, siteyi kapalı ya da ticari yapacaksan bu veriyi gözden geçir.
- Ayrıntılı bildirimler: `public/quran/KAYNAK.txt`
- Yazı tipleri: Amiri, Amiri Quran, Cormorant Garamond, Inter (SIL Open Font License)
- Okuma denetimi: [Tilawa](https://tilawa.dev) (MIT)
