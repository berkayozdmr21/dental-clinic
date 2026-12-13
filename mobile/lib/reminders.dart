import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:timezone/timezone.dart' as tz;

import 'api.dart';

/// Randevudan bir gün önce, telefonun kendi bildirimiyle hatırlatır (sunucu ya da SMS gerekmez).
class Reminders {
  static final _plugin = FlutterLocalNotificationsPlugin();
  static Future<void> _queue = Future.value();
  static bool _ready = false, _asked = false;
  static final _announced = <int>{};

  static const _details = NotificationDetails(
    android: AndroidNotificationDetails('randevu', 'Randevu hatırlatmaları', importance: Importance.high),
    iOS: DarwinNotificationDetails(),
  );

  /// Hatırlatma anı (UTC). Geçmişte kalıyorsa ya da randevu kapalıysa null.
  static DateTime? timeFor(Appointment a, DateTime nowUtc) {
    if (a.status != 'Pending' && a.status != 'Confirmed') return null;
    // Klinik saati UTC+3'tür.
    final at = DateTime.parse('${a.date}T${a.start}:00+03:00').subtract(const Duration(days: 1));
    return at.isAfter(nowUtc) ? at : null;
  }

  /// Kurulu hatırlatmaları listeyle eşitler; iptal ve ertelemeler de böylece yansır.
  static Future<void> sync(List<Appointment> appointments) =>
      _queue = _queue.then((_) => _sync(appointments)).catchError((Object e) {
            debugPrint('Hatırlatma kurulamadı: $e');
          });

  static Future<void> _initialize() async {
    if (_ready) return;
    await _plugin.initialize(
      settings: const InitializationSettings(
        android: AndroidInitializationSettings('@mipmap/ic_launcher'),
        iOS: DarwinInitializationSettings(requestAlertPermission: false, requestBadgePermission: false, requestSoundPermission: false),
      ),
    );
    _ready = true;
  }

  /// İzin, ancak bildirilecek bir şey olunca istenir.
  static void _askOnce() {
    if (_asked) return;
    _asked = true;
    _plugin.resolvePlatformSpecificImplementation<IOSFlutterLocalNotificationsPlugin>()?.requestPermissions(alert: true, sound: true).ignore();
    _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()?.requestNotificationsPermission().ignore();
  }

  /// Bekleme listesinde yer açıldıysa (uygulama açıkken) bir kez bildirir.
  static Future<void> announce(List<Waiting> list) => _queue = _queue.then((_) async {
        for (final w in list.where((w) => w.freeSlots > 0 && !_announced.contains(w.id))) {
          await _initialize();
          _askOnce();
          _announced.add(w.id);
          // Randevu hatırlatmalarının kimlikleriyle çakışmaması için büyük bir aralık.
          await _plugin.show(id: 1000000 + w.id, title: 'Yer açıldı', body: '${longDate(w.date)} için saat seçebilirsin.', notificationDetails: _details);
        }
      }).catchError((Object e) {
        debugPrint('Bildirim gösterilemedi: $e');
      });

  static Future<void> _sync(List<Appointment> appointments) async {
    await _initialize();
    // Yalnızca bekleyenler silinir; gösterilmiş "yer açıldı" bildirimi kalır.
    await _plugin.cancelAllPendingNotifications();

    final now = DateTime.now().toUtc();
    final due = [for (final a in appointments) if (timeFor(a, now) case final at?) (a, at)];
    if (due.isEmpty) return;
    _askOnce();
    for (final (a, at) in due) {
      await _plugin.zonedSchedule(
        id: a.id,
        title: 'Yarın randevun var',
        // Kilit ekranında görüneceği için tedavi adı yazılmaz.
        body: '${a.forName.isEmpty ? '' : '${a.forName}: '}${longDate(a.date)}, ${a.start} · ${a.doctorName}. Geleceğini uygulamadan bildirebilirsin.',
        scheduledDate: tz.TZDateTime.from(at, tz.UTC),
        notificationDetails: _details,
        androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
      );
    }
  }
}
