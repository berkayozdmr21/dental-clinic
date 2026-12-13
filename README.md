# Mine Diş Kliniği – Randevu Sistemi

Bir diş kliniği için **web sitesi**, **klinik paneli** ve **mobil uygulama**. Üçü de aynı sunucuya
ve veritabanına bağlanır: mobilde alınan randevu panele anında düşer, panelde onaylanınca
hastanın ekranında güncellenir.

> Klinik ve hekim adları örnektir. Görüntülerdeki hastalar uydurmadır.

**React + TypeScript + Three.js** · **ASP.NET Core 8 + SQLite** · **Flutter**

## Web sitesi

Açılışta, kaydırdıkça temizlenen üç boyutlu bir diş:

| Kaydırmadan önce | Kaydırdıkça |
|---|---|
| ![Lekeli diş ile açılış ekranı](docs/screenshots/web-giris.jpg) | ![Temizlenmiş, parlayan diş](docs/screenshots/web-animasyon.jpg) |

| Tedaviler ve "Ağrın mı var?" | Gün ve saat seçimi |
|---|---|
| ![Tedavi kartları ve ağrı yardımı](docs/screenshots/web-tedaviler.jpg) | ![Gün şeridi ve boş saatler](docs/screenshots/web-saat-secimi.jpg) |

| Randevularım | Klinik paneli |
|---|---|
| ![Bekleme listesi, tedavi planı ve randevu](docs/screenshots/web-randevularim.jpg) | ![Üç hekimin günlük takvimi](docs/screenshots/web-panel.jpg) |

## Mobil uygulama

| Ana sayfa | Saat seçimi | Randevularım | Fırçalama sayacı |
|---|---|---|---|
| <img src="docs/screenshots/mobil-ana-sayfa.png" width="200" alt="Mobil ana sayfa"> | <img src="docs/screenshots/mobil-saat-secimi.png" width="200" alt="Mobil saat seçimi"> | <img src="docs/screenshots/mobil-randevularim.png" width="200" alt="Mobil randevularım"> | <img src="docs/screenshots/mobil-fircalama.png" width="200" alt="İki dakikalık fırçalama sayacı"> |

## Neler yapıldı

### Hasta (web ve mobil)
- Dört adımda randevu: tedavi → hekim (ya da "Fark etmez") → gün ve saat → onay
- Neyi olduğunu bilmeyen için "Ağrın mı var?" kartı: diş ağrısı / diş eti / bilmiyorum → muayene
- Misafir olarak başlayıp onay adımında üye olma, kaldığı yerden devam
- Randevuyu erteleme ve iptal; tedaviye göre bakım önerileri
- Aile üyeleri için randevu
- Dolu gün için bekleme listesi
- Tedavi planının adımlarını ve ilerlemesini görme
- Randevudan önce "Geliyorum" teyidi, takvime ekleme
- Klinikten alınan kodla şifre sıfırlama, KVKK aydınlatma metni (taslak)
- Mobilde: randevudan bir gün önce hatırlatma ve 2 dakikalık diş fırçalama sayacı

### Klinik paneli (web, `/panel`)
- Onay bekleyen istekler ve hekim sütunlu günlük takvim
- Telefonla arayana randevu açma; randevuyu başka saate ya da hekime taşıma
- Hasta kartı: geçmiş, not, tedavi planı, şifre sıfırlama kodu
- Bekleme listesi ve 6 aydır gelmeyenler için "Kontrol zamanı"
- Haftalık özet
- Hekim, tedavi, çalışma saati, izin ve klinik bilgilerini yönetme
- Hekim girişi: her hekim yalnızca kendi takvimini görür

### Sunucu
- Çalışma düzeni: pazartesi–cuma 09:00–18:00, cumartesi 09:00–14:00, pazar kapalı (panelden değişir)
- Aynı hekime çakışan randevu verilemez; bütün kurallar yalnızca sunucuda
- Ekranlar kendiliğinden yenilenir (Server-Sent Events)
- Hasta, klinik ve hekim rolleri (JWT); giriş denemelerine hız sınırı
- Günde bir veritabanı yedeği, son 14 gün saklanır

Ayrıntılı tasarım, veri modeli ve API uçları: [docs/MIMARI.md](docs/MIMARI.md)

## Klasörler

| Klasör | İçerik |
|---|---|
| `backend/` | ASP.NET Core API ve testleri |
| `web/` | React sitesi ve klinik paneli |
| `mobile/` | Flutter uygulaması |
| `docs/` | Mimari belgesi ve ekran görüntüleri |

## Kurulum

Gerekenler: .NET 8 SDK, Node 20+, Flutter 3.4x, iOS Simulator için Xcode.

İlk kurulumda klinik paneli hesabı için örnek ayar dosyasını kopyalayıp içine kendi şifrenizi yazın
(bu dosya depoya girmez):
```bash
cp backend/Clinic.Api/appsettings.Development.example.json backend/Clinic.Api/appsettings.Development.json
```

Sonra üç ayrı terminalde:

1. Sunucu – http://localhost:5080
```bash
cd backend/Clinic.Api && dotnet run
```

2. Web sitesi – http://localhost:5173
```bash
cd web && npm install && npm run dev
```

3. Mobil uygulama (önce bir simülatör açın)
```bash
cd mobile && flutter run
```

## Hesaplar
- **Klinik paneli** (http://localhost:5173/panel): `appsettings.Development.json` içine yazdığınız telefon ve şifre.
- **Hasta:** web ya da mobilde "Kayıt ol". Şifresini unutana klinik, panelde **Hastalar** kartından kod üretir.
- **Hekim:** klinik panelinde **Hekimler → Giriş hesapları**'ndan açılır.

## Testler
```bash
cd backend && dotnet test
```
```bash
cd mobile && flutter test
```
Uçtan uca mobil test (sunucu açık ve hasta hesabı kayıtlı olmalı):
```bash
cd mobile && flutter test integration_test/booking_flow_test.dart --dart-define=TEST_PHONE=05XXXXXXXXX --dart-define=TEST_PASSWORD=sifreniz
```
Diğer uçtan uca testler: `guest_flow_test.dart`, `new_features_test.dart` ve `care_flow_test.dart`;
gereken hazırlık dosyaların başında yazılıdır.

## Sık yapılacaklar
- **Yedekten dönmek:** sunucuyu kapatın, `backend/Clinic.Api/App_Data/backups/` içinden istediğiniz günün
  dosyasını `App_Data/clinic.db` üzerine kopyalayın (varsa `clinic.db-wal` ve `clinic.db-shm` dosyalarını silin).
- **Veriyi sıfırlamak:** sunucuyu kapatıp `backend/Clinic.Api/App_Data/clinic.db` dosyasını silin.
- **Klinik adı, telefon, adres, harita:** panelde **Klinik bilgileri**.
  (Mobil ve web'deki "mine." logosu ve tanıtım yazıları koddadır.)
- **Gerçek telefonda denemek:** telefon ve bilgisayar aynı ağda olmalı. Sunucuyu
  `dotnet run --urls http://0.0.0.0:5080` ile açın, `appsettings.json` içindeki
  `AllowedHosts` satırına bilgisayarın IP adresini ekleyin ve
  `flutter run --dart-define=API_URL=http://IP-ADRESI:5080` kullanın.

## Bilinen sınırlar
- Proje yerel çalışmak üzere yapıldı. İnternete açmadan önce HTTPS, telefon doğrulaması (SMS) ve
  KVKK metninin hukukçu onayı gerekir.
- Mobil uygulama yalnızca iOS simülatöründe denendi; Android denenmedi.

## Lisans
[MIT](LICENSE)
