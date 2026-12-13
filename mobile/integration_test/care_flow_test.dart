// "Geliyorum" teyidi, tedavi planı, fırçalama sayacı ve dolu günde bekleme listesi.
// Hazırlık: hastanın yarına onaylı bir randevusu ve bir tedavi planı; FULL_DAY günü Dt. Zeynep Demir için kapalı.
//   flutter test integration_test/care_flow_test.dart -d <simülatör> \
//     --dart-define=TEST_PHONE=05XX --dart-define=TEST_PASSWORD=... --dart-define=FULL_DAY=2026-12-30
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:mine_clinic/api.dart';
import 'package:mine_clinic/main.dart' as app;

const phone = String.fromEnvironment('TEST_PHONE');
const password = String.fromEnvironment('TEST_PASSWORD');
const fullDay = String.fromEnvironment('FULL_DAY');

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('teyit, plan, sayaç ve bekleme listesi', (tester) async {
    Future<void> waitFor(Finder finder) async {
      for (var i = 0; i < 100 && finder.evaluate().isEmpty; i++) {
        await tester.pump(const Duration(milliseconds: 100));
      }
      expect(finder, findsWidgets);
      await tester.pump(const Duration(milliseconds: 700));
    }

    Future<void> tap(Finder finder) async {
      await waitFor(finder);
      // Ortaya kaydır: en üstte kalan öğe durum çubuğunun altında dokunulamayabilir.
      await Scrollable.ensureVisible(tester.element(finder.first), alignment: 0.5);
      await tester.pump(const Duration(milliseconds: 300));
      await tester.tap(finder.first);
      await tester.pump(const Duration(milliseconds: 700));
    }

    app.main();
    await waitFor(find.text('Ana sayfa'));
    if (Api.userName.value != null) await Api.logout();
    await Api.authenticate(register: false, phone: phone, password: password);

    await tap(find.text('Randevularım'));
    await waitFor(find.text('Kanal tedavisi'));
    await tap(find.text('Geliyorum'));
    await waitFor(find.text('✓ Geleceğini bildirdin'));
    expect(find.text('Takvime ekle'), findsOneWidget);

    await tap(find.text('Ana sayfa'));
    await waitFor(find.text('Tedaviler'));
    await tester.scrollUntilVisible(find.text('Fırçalama sayacı'), 300, scrollable: find.byType(Scrollable).first);
    await tap(find.text('Fırçalama sayacı'));
    await tap(find.text('Başla'));
    for (var i = 0; i < 25; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
    expect(find.text('Sağ üst dişler'), findsOneWidget);
    await tap(find.text('Duraklat'));
    expect(find.text('Devam et'), findsOneWidget);
    expect(find.text('2:00'), findsNothing);
    await tap(find.byType(BackButton));

    await tester.scrollUntilVisible(find.text('Muayene'), -300, scrollable: find.byType(Scrollable).first);
    await tap(find.text('Muayene'));
    await waitFor(find.text('Kimle görüşmek istersin?'));
    await tap(find.text('Dt. Zeynep Demir'));
    await waitFor(find.text('Ne zaman?'));
    final day = find.text('${DateTime.parse(fullDay).day}'); // gün şeridindeki sayı
    final strip = find.byWidgetPredicate((w) => w is Scrollable && w.axisDirection == AxisDirection.right);
    await tester.scrollUntilVisible(day, 300, scrollable: strip);
    await tap(day);
    await waitFor(find.text('Bu gün dolu.'));
    await tap(find.text('Bekleme listesine ekle'));
    await waitFor(find.textContaining('Listeye alındın'));
  });
}
