# Mine Diş Kliniği – Sistem Tasarımı ve Mimari

> "Mine Diş Kliniği" ve hekim isimleri örnektir; hepsi veritabanından gelir, panelden değiştirilebilir.

## 1. Genel görünüm

```mermaid
flowchart LR
  subgraph İstemciler
    W["Web sitesi<br/>React + TypeScript<br/>:5173"]
    P["Klinik paneli<br/>(web içinde /panel)"]
    M["Mobil uygulama<br/>Flutter"]
  end
  subgraph Sunucu["ASP.NET Core 8 Web API :5080"]
    E["REST uçları<br/>/api/..."]
    S["İş kuralları<br/>Availability + Booking"]
    V["Canlı yayın<br/>/api/events (SSE)"]
  end
  DB[("SQLite<br/>clinic.db")]
  W --> E
  P --> E
  M --> E
  E --> S --> DB
  V -. "takvim değişti" .-> W
  V -. "takvim değişti" .-> P
  V -. "takvim değişti" .-> M
```

Web ve mobil **aynı API'yi ve aynı veritabanını** kullanır. Mobilde alınan randevu, klinik
panelinde sayfa yenilemeden görünür; panelde onaylanan randevu mobilde "Onaylandı" olur.

Her şey bu bilgisayarda çalışır. Yazı tipleri projeye gömülüdür, internet gerekmez
(yalnızca ilk paket kurulumunda gerekir).

## 2. Katmanlar

| Katman | Teknoloji | Görevi |
|---|---|---|
| Web | React 19, Vite, Three.js | Tanıtım + kaydırma animasyonu, randevu, panel |
| Mobil | Flutter | Randevu alma, erteleme, iptal, teyit, hatırlatma, takvime ekleme, fırçalama sayacı |
| API | ASP.NET Core 8 (Minimal API) | Kimlik, kurallar, veri |
| Veri | EF Core + SQLite | Tek dosyalık yerel veritabanı |

İş kuralları **yalnızca sunucudadır**. Web ve mobil boş saat hesaplamaz; sunucuya sorar.

## 3. Veri modeli

```mermaid
erDiagram
  USERS ||--o{ APPOINTMENTS : "hasta"
  DOCTORS ||--o{ APPOINTMENTS : "bakar"
  SERVICES ||--o{ APPOINTMENTS : "tedavi"
  DOCTORS ||--o{ TIME_OFF : "izin"
  USERS ||--o{ FAMILY_MEMBERS : "yakını"
  USERS ||--o{ WAITLIST : "bekler"
  USERS |o--o{ TREATMENT_PLANS : "planı"
  USERS { int Id string FullName string Phone string PasswordHash string Role int DoctorId date ConsentAtUtc }
  DOCTORS { int Id string Name string Specialty string Bio string Color bool Active }
  SERVICES { int Id string Name int DurationMinutes bool Active string CareTips }
  APPOINTMENTS { int Id date Date int StartMinute int EndMinute string Status string Source string MovedFrom int FamilyMemberId date AttendConfirmedUtc }
  FAMILY_MEMBERS { int Id int UserId string FullName }
  WAITLIST { int Id int PatientId string PatientName int ServiceId int DoctorId date Date }
  TREATMENT_PLANS { int Id int PatientId string PatientPhone string PatientName string Title json Steps }
  PATIENT_RECORDS { string Phone string Note date RecallCalledOn }
  CLINIC_SETTINGS { int Id string Name string Phone string Address string MapUrl }
  WORKING_DAYS { int Day bool IsClosed int Open int Close int BreakStart int BreakEnd }
  TIME_OFF { int Id int DoctorId date Date int StartMinute int EndMinute string Reason }
```

Saatler "gece yarısından itibaren dakika" olarak, klinik saat diliminde (Europe/Istanbul) tutulur.

## 4. Randevu kuralları

- Pazartesi–Cuma 09:00–18:00, öğle arası 12:30–13:30 *(varsayım, panelden değişir)*
- Cumartesi 09:00–14:00
- Pazar kapalı
- Saat aralığı 30 dakika; tedavi süresi 30 / 60 / 90 dakika
- Tedavi kapanıştan veya öğle arasından taşamaz
- Aynı hekime çakışan iki randevu verilemez (sunucu kilit altında tekrar kontrol eder)
- Aynı kişi aynı saatte iki randevu alamaz, en fazla 3 gelecek randevusu olabilir (aile üyeleri ayrı sayılır; en fazla 6 üye)
- Klinik, telefonla arayan hastanın randevusunu panelden başka saate ya da hekime taşıyabilir; taşınan randevu onaylı olur
- Hasta randevusunu en geç 2 saat önce iptal edebilir ya da erteleyebilir; ertelenen randevu yeniden onaya düşer
- En fazla 60 gün sonrasına randevu alınır
- "Fark etmez" seçilirse o gün en az dolu hekim atanır
- Onaylı randevuda bir gün önce ve randevu günü "Geliyorum" teyidi istenir; randevu taşınırsa teyit sıfırlanır
- Dolu bir gün için bekleme listesine girilir (kişi başı 5 kayıt). Saat kimseye ayrılmaz: açılınca listedekiler görür, ilk alan alır
- 6 ayı geçen ve önünde randevusu olmayan hasta "Kontrol zamanı" listesine düşer
- Tedavi planı 1–12 adımdır; hekim yalnızca kendisine gelen hastanınkini görür

## 5. Randevu akışı

```mermaid
sequenceDiagram
  participant H as Hasta (web/mobil)
  participant A as API
  participant K as Klinik paneli
  H->>A: GET /api/availability (tarih, tedavi, hekim)
  A-->>H: boş saatler
  H->>A: POST /api/appointments
  A->>A: kilit + çakışma kontrolü
  A-->>H: randevu (Bekliyor)
  A-->>K: SSE "changed"
  K->>A: PATCH durum = Onaylandı
  A-->>H: SSE "changed" → ekran güncellenir
```

## 6. API uçları

| Uç | Kim | Ne yapar |
|---|---|---|
| `GET /api/clinic` | herkes | Klinik bilgisi ve çalışma saatleri |
| `GET /api/doctors`, `GET /api/services` | herkes | Listeler |
| `GET /api/availability` | herkes | Bir günün boş saatleri |
| `GET /api/availability/days` | herkes | Gün gün boş saat sayısı |
| `POST /api/auth/register`, `login` | herkes | Telefon + şifre, JWT döner |
| `GET /api/appointments/mine` | hasta | Randevularım |
| `POST /api/appointments` | hasta | Randevu al |
| `POST /api/appointments/{id}/cancel` | hasta | İptal |
| `GET /api/appointments/{id}/days`, `slots`; `POST .../reschedule` | hasta | Erteleme |
| `/api/family`, `/api/waitlist` | hasta | Aile üyeleri, bekleme listesi |
| `POST /api/appointments/{id}/attend` | hasta | "Geliyorum" |
| `GET /api/plans` | hasta | Tedavi planım |
| `/api/admin/plans` | klinik, hekim | Tedavi planı ve adımları |
| `/api/admin/waitlist`, `recall`, `appointments/{id}/move` | klinik | Bekleyenler, kontrol zamanı, taşıma |
| `POST /api/auth/reset` | herkes | Klinikten alınan kodla yeni şifre |
| `GET /api/privacy` | herkes | KVKK metni (taslak) |
| `/api/admin/appointments`, `doctors`, `time-off` (okuma ve durum) | klinik, hekim | Hekim yalnızca kendi kayıtlarını görür |
| `/api/admin/...` (diğerleri) | klinik | Hasta kartı, haftalık özet, hekim, giriş hesabı, tedavi, saat, izin, klinik bilgileri |
| `GET /api/events` | herkes | "Takvim değişti" sinyali (kişisel veri taşımaz) |

## 7. Güvenlik (yerel kurulum için)

- Şifreler ASP.NET `PasswordHasher` ile özetlenir.
- JWT anahtarı ilk açılışta rastgele üretilir, `App_Data/` içinde kalır.
- Giriş uçlarında hız sınırı vardır.
- Panel uçları `Staff` rolüne açıktır; `Doctor` rolü yalnızca kendi takvimine erişir.
- Şifre sıfırlama kodu 30 dakika geçerli, tek kullanımlık, en fazla 5 denemelidir. Şifre değişince
  eski oturumlar süreleri dolana kadar (14 gün) açık kalır.
- Günde bir veritabanı kopyası `App_Data/backups/` içine alınır, son 14 gün saklanır. Kopya aynı
  diskte durur: disk arızasına karşı ayrıca başka bir yere taşınmalıdır.
- Hasta tedavi planını yalnızca hesabına bağlıysa görür (plan yazıldığında hesabı olmalı).
- "Yer açıldı" bildirimi yalnızca uygulama açılıp liste okunduğunda çıkar; kapalı telefona
  anlık bildirim için bir bildirim sunucusu gerekir.
- Hatırlatma telefonun yerel bildirimidir; uygulama açılıp randevular okundukça güncellenir.
  Uygulama hiç açılmazsa klinikte yapılan iptal telefondaki hatırlatmaya yansımaz.

**İnternete açmadan önce** gerekenler: HTTPS, örnek panel şifresinin değiştirilmesi,
SMS ile telefon doğrulama, SQLite yerine PostgreSQL/SQL Server, EF migration'ları (şimdilik yeni
sütunlar açılışta `SchemaUpgrade` ile eklenir), KVKK metninin ve bakım önerilerinin uzman onayı.
