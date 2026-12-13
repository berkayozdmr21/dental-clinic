import 'package:flutter_test/flutter_test.dart';
import 'package:mine_clinic/api.dart';
import 'package:mine_clinic/reminders.dart';
import 'package:mine_clinic/screens/brushing.dart';
import 'package:mine_clinic/widgets.dart';

void main() {
  test('tarih Türkçe yazılır', () {
    expect(longDate('2026-12-14'), '14 Aralık Pazartesi');
  });

  test('diş çizimi kendi alanında kalır', () {
    final bounds = toothPath().getBounds();
    expect(bounds.left >= 0 && bounds.right <= 200 && bounds.bottom <= 240, isTrue);
  });

  test('hatırlatma randevudan 24 saat önce, klinik saatine göre', () {
    Appointment a(String status) => Appointment.fromJson({
          'id': 1, 'date': '2026-12-16', 'start': '10:00', 'end': '10:30', 'status': status,
          'doctorName': 'Dt. Elif Aksoy', 'serviceName': 'Muayene', 'canCancel': true,
        });
    final now = DateTime.utc(2026, 12, 14);
    expect(Reminders.timeFor(a('Confirmed'), now), DateTime.utc(2026, 12, 15, 7));
    expect(Reminders.timeFor(a('Cancelled'), now), isNull);
    expect(Reminders.timeFor(a('Pending'), DateTime.utc(2026, 12, 15, 8)), isNull);
  });

  test('fırçalama sayacı 30 saniyede bir bölge değiştirir', () {
    expect([0, 29, 30, 95, 120].map((s) => BrushingScreen.zoneAt(Duration(seconds: s))), [0, 0, 1, 3, 3]);
  });
}
