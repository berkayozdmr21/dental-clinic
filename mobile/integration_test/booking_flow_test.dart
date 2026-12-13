// Uçtan uca: giriş → randevu al → listede gör. Sunucu (localhost:5080) açık olmalı.
//   flutter test integration_test --dart-define=TEST_PHONE=05XXXXXXXXX --dart-define=TEST_PASSWORD=... -d <simülatör>
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:mine_clinic/api.dart';
import 'package:mine_clinic/main.dart' as app;

const phone = String.fromEnvironment('TEST_PHONE');
const password = String.fromEnvironment('TEST_PASSWORD');

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('hasta mobilden randevu alır', (tester) async {
    // Sürekli dönen animasyonlar olduğu için pumpAndSettle yerine beklenen öğeyi bekliyoruz.
    Future<void> waitFor(Finder finder) async {
      for (var i = 0; i < 100 && finder.evaluate().isEmpty; i++) {
        await tester.pump(const Duration(milliseconds: 100));
      }
      expect(finder, findsWidgets);
      await tester.pump(const Duration(milliseconds: 700));
    }

    Future<void> tap(Finder finder) async {
      await waitFor(finder);
      await tester.ensureVisible(finder.first);
      await tester.pump(const Duration(milliseconds: 300));
      await tester.tap(finder.first);
      await tester.pump(const Duration(milliseconds: 700));
    }

    app.main();
    await waitFor(find.text('Ana sayfa'));
    if (Api.userName.value != null) await Api.logout();

    await tap(find.text('Hesap'));
    await waitFor(find.byType(TextField));
    await tester.enterText(find.byType(TextField).at(0), phone);
    await tester.enterText(find.byType(TextField).at(1), password);
    await tap(find.widgetWithText(FilledButton, 'Giriş yap'));
    await waitFor(find.text('Çıkış yap'));

    await tap(find.text('Ana sayfa'));
    await tap(find.text('Diş taşı temizliği'));
    await tap(find.text('Fark etmez'));
    await tap(find.text('11:00'));
    await tap(find.text('11:00 ile devam et'));
    await tap(find.text('Randevuyu onayla'));
    await waitFor(find.text('Randevun alındı.'));
    await tap(find.text('Randevularıma git'));
    await waitFor(find.text('11:00'));
  });
}
