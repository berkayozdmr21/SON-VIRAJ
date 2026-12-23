<div align="center">

# 🏁 SON VİRAJ

### Tarayıcıda oynanan 3 boyutlu Türkçe araba yarışı oyunu

**5 mod · 20 araba · 5 harita · büyük şehir · elle tamir edilen atölye**

![Three.js](https://img.shields.io/badge/Three.js-0.165-000000?logo=threedotjs&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-F7DF1E?logo=javascript&logoColor=black)
![Derleme](https://img.shields.io/badge/derleme%20ad%C4%B1m%C4%B1-yok-2ea44f)
![Lisans](https://img.shields.io/badge/lisans-Apache--2.0-blue)

</div>

## 🎬 Tanıtım videosu

https://github.com/user-attachments/assets/9f3d4a5c-5b85-492d-bd46-03b2fda14cca

<div align="center">

[720p sürümünü indir](video/son-viraj-tanitim.mp4)

</div>

> Videodaki sürüşler ve atölyedeki dokunuşlar bir kayıt senaryosuyla otomatik yapılmıştır. Tepeden ve arkaya bakan kamera çekimleri yalnızca videoya özeldir.

## 📸 Ekran görüntüleri

| Yarış | Gece Şehri |
|:---:|:---:|
| ![Sahil Yolu'nda yarış](docs/yaris.jpg) | ![Gece Şehri'nde yarış](docs/gece.jpg) |
| **Serbest gezinti** | **Polisten kaçış** |
| ![Büyük şehirde gezinti](docs/sehir.jpg) | ![Gece polisten kaçış](docs/polis.jpg) |
| **Park** | **Atölye** |
| ![Park modu](docs/park.jpg) | ![Atölyede tamir](docs/atolye.jpg) |

## 🎮 Oyun modları

| Mod | Ne yapıyorsun? |
|---|---|
| 🏎️ **Yarış** | Botlara karşı 3 tur. İlk 3'e girersen para kazanırsın. |
| 🏙️ **Serbest Gezinti** | Büyük şehirde ya da yarış haritalarında dolaşırsın; trafik yoğunluğunu sen seçersin. |
| 🅿️ **Park** | 6 bölüm: burun önde, geri geri, paralel ve dar alanda park. |
| ⏱️ **Zamana Karşı** | Süre dolmadan hedefe yetişirsin. |
| 🚓 **Polisten Kaçış** | Gece şehrinde sokak aralarına kaçıp saklanırsın. Zorluğa göre 2 ila 7 ekip peşine düşer. |

## ✨ Öne çıkanlar

- **20 kurgusal araba** — yalnızca ilki açık, diğerleri kazandığın parayla açılır.
- **Yükseltme ve modifiye** — motor, turbo, lastik, fren, hafifletme, aerodinamik, nitro; boya, jant, spoiler, neon.
- **5 harita** — Sahil Yolu, Dağ Geçidi, Kızıl Kanyon, Gece Şehri ve Buz Vadisi. Her birinin zemin tutuşu ve ödülü farklı.
- **4 zorluk** — Kolay, Orta, Zor, İmkansız. Zorluk arttıkça ödül de artar.
- **Büyük kazalar** — hızla dik çarparsan takla animasyonu oynar ve yarışı kaybedersin.
- **Benzin ve hasar kalıcı** — pit cebinde ya da benzinlikte pompayı elinle takarsın.
- **Atölye** — karakter kaputu açar; parçayı sürükler, cıvatayı dokunarak sıkar, boyayı parmağınla atarsın.
- **Hazır görsel veya ses dosyası yok** — arabalar, şehir, dokular ve sesler kodla üretilir.

## 🚀 Çalıştırma

Oyun düz HTML + JavaScript'tir; derleme gerekmez. Dosyayı çift tıklayarak açmak yerine küçük bir yerel sunucu kullan:

```bash
git clone https://github.com/berkayozdmr21/SON-VIRAJ.git
cd SON-VIRAJ
npx serve .
```

Terminalde yazan adresi tarayıcıda aç. Three.js ve yazı tipi internetten yüklendiği için bağlantı gerekir. İlerleme tarayıcında saklanır.

## 🕹️ Kontroller

**Telefonda** yatay tut: yön okları (ya da ayarlardan kaydırmalı direksiyon), GAZ, FREN ve N₂O düğmeleri.

**Bilgisayarda:**

| Tuş | İşlev |
|---|---|
| Yön tuşları veya `W` `A` `S` `D` | Sürüş |
| `Boşluk` | El freni |
| `Shift` | Nitro |
| `C` | Kamera değiştir |
| `P` / `Esc` | Duraklat |

Park ve gezintide araç dururken FREN geri vites olur.

## 📁 Proje yapısı

```
index.html          Menüler ve oyun arayüzü
style.css           Arayüz stilleri
js/
├─ main.js          Menü akışı, çizim döngüsü, kontroller
├─ physics.js       Araç fiziği
├─ race.js          Yarış modu ve botlar
├─ drive.js         Gezinti, park, zamana karşı, polis
├─ world.js         Yarış haritaları
├─ city.js          Büyük şehir
├─ citytex.js       Şehir dokuları
├─ cars.js          Araba modelleri
├─ carlite.js       Trafik ve park halindeki araçlar
├─ traffic.js       Trafik ve ışıklar
├─ workshop.js      Atölye ve benzinlik
└─ audio.js         Motor ve efekt sesleri
```

## 📄 Lisans

[Apache License 2.0](LICENSE)

Oyundaki araba adları ve markalar kurgusaldır.
