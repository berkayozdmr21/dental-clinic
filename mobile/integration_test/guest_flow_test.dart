// Kayıtsız ziyaretçi: saat seçer, son adımda kayıt olur ve aynı yerden devam eder.
// Sunucu (localhost:5080) açık olmalı. Her çalıştırmada yeni bir deneme hesabı açar, randevu oluşturmaz.
//   flutter test integration_test/guest_flow_test.dart -d <simülatör>
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:mine_clinic/api.dart';
import 'package:mine_clinic/main.dart' as app;

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('kayıt olunca randevu kaldığı yerden devam eder', (tester) async {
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
    await tester.pump(const Duration(seconds: 1));

    await tap(find.text('Dolgu'));
    await tap(find.text('Dt. Mert Kaya'));
    await tap(find.text('15:00'));
    await tap(find.text('15:00 ile devam et'));
    await waitFor(find.text('Son bir bakış.'));

    await tap(find.text('Kayıt ol'));
    final suffix = (DateTime.now().millisecondsSinceEpoch % 10000000).toString().padLeft(7, '0');
    await tester.enterText(find.byType(TextField).at(0), 'Misafir Denemesi');
    await tester.enterText(find.byType(TextField).at(1), '0555$suffix');
    await tester.enterText(find.byType(TextField).at(2), 'deneme-$suffix');
    await tap(find.byKey(const Key('consent')));
    await tap(find.widgetWithText(FilledButton, 'Hesap oluştur'));

    // Geri atılmadı: aynı onay ekranı, aynı saat, artık onay düğmesiyle.
    await waitFor(find.text('Randevuyu onayla'));
    expect(find.text('Son bir bakış.'), findsOneWidget);
    expect(find.text('15:00'), findsOneWidget);
    expect(find.textContaining('Dt. Mert Kaya'), findsOneWidget);

    await Api.logout();
  });
}
