# Mine Diş Kliniği – Randevu Sistemi

Web sitesi (React), mobil uygulama (Flutter) ve ortak sunucu (ASP.NET Core + SQLite).
Her şey bu bilgisayarda çalışır. Tasarım ve kurallar: [docs/MIMARI.md](docs/MIMARI.md)

## Gerekenler
.NET 8 SDK, Node 20+, Flutter 3.4x, iOS Simulator için Xcode.

## Çalıştırma (üç ayrı terminal)

İlk kurulumda klinik paneli hesabı için örnek ayar dosyasını kopyalayıp içine kendi şifrenizi yazın
(bu dosya depoya girmez):
```bash
cp backend/Clinic.Api/appsettings.Development.example.json backend/Clinic.Api/appsettings.Development.json
```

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
- **Klinik paneli** (http://localhost:5173/panel): telefon ve şifre
  `backend/Clinic.Api/appsettings.Development.json` içinde (yalnızca yerel deneme).
- **Hasta:** web ya da mobilde "Kayıt ol". Şifresini unutana klinik, panelde **Hastalar** kartından kod üretir.
- **Hekim:** klinik panelinde **Hekimler → Giriş hesapları**'ndan açılır; yalnızca kendi takvimini görür.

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
Diğer uçtan uca testler: `guest_flow_test.dart` (parametresiz) ve `new_features_test.dart`
(ayrıca `RESET_CODE` ister) ve `care_flow_test.dart` (teyit, plan, sayaç, bekleme listesi);
gereken hazırlık dosyaların başında yazılıdır.

## Sık yapılacaklar
- **Yedekten dönmek:** sunucuyu kapatın, `backend/Clinic.Api/App_Data/backups/` içinden istediğiniz günün
  dosyasını `App_Data/clinic.db` üzerine kopyalayın (varsa `clinic.db-wal` ve `clinic.db-shm` dosyalarını silin).
- **Veriyi sıfırlamak:** sunucuyu kapatıp `backend/Clinic.Api/App_Data/clinic.db` dosyasını silin.
- **Klinik adı, telefon, adres, harita:** panelde **Klinik bilgileri**.
  (Mobil ve web'deki "mine." logosu ve tanıtım yazıları koddadır.)
- **Hekim, tedavi, bakım önerileri, çalışma saati, izin:** klinik panelinden.
- **Gerçek telefonda denemek:** telefon ve bilgisayar aynı ağda olmalı. Sunucuyu
  `dotnet run --urls http://0.0.0.0:5080` ile açın, `appsettings.json` içindeki
  `AllowedHosts` satırına bilgisayarın IP adresini ekleyin ve
  `flutter run --dart-define=API_URL=http://IP-ADRESI:5080` kullanın.
  iOS yalnızca yerel ağa düz HTTP ile izin verir; internete açmadan önce HTTPS gerekir.
- Android emülatörü bu bilgisayarda kurulu olmadığı için Android tarafı denenmedi.
