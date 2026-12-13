// Şifre sıfırlama, erteleme, bakım önerileri ve iletişim kartı.
// Hazırlık: sunucuda hesabı ve bir gelecek randevusu olan bir hasta, klinik panelinden alınmış sıfırlama kodu.
//   flutter test integration_test/new_features_test.dart -d <simülatör> \
//     --dart-define=TEST_PHONE=05XX --dart-define=TEST_PASSWORD=... --dart-define=RESET_CODE=123456
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:mine_clinic/api.dart';
import 'package:mine_clinic/main.dart' as app;

const phone = String.fromEnvironment('TEST_PHONE');
const password = String.fromEnvironment('TEST_PASSWORD');
const code = String.fromEnvironment('RESET_CODE');

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('yeni şifreyle girer, randevuyu erteler, önerileri görür', (tester) async {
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

    await waitFor(find.text('Tedaviler'));
    await tester.scrollUntilVisible(find.text('Bize ulaş'), 300, scrollable: find.byType(Scrollable).first);

    await tap(find.text('Hesap'));
    await tap(find.text('Kayıt ol'));
    await tap(find.text('Aydınlatma metnini oku'));
    await waitFor(find.text('Hakların'));
    Navigator.of(tester.element(find.text('Hakların'))).pop();
    await tester.pump(const Duration(seconds: 1));
    await tap(find.text('Giriş yap'));

    await tap(find.text('Şifremi unuttum'));
    await tester.enterText(find.byType(TextField).at(0), phone);
    await tester.enterText(find.byType(TextField).at(1), code);
    await tester.enterText(find.byType(TextField).at(2), password);
    await tap(find.widgetWithText(FilledButton, 'Şifreyi yenile'));
    await waitFor(find.text('Çıkış yap'));

    await tap(find.text('Randevularım'));
    await tap(find.text('Saati değiştir'));
    await tap(find.text('15:30'));
    await tap(find.textContaining('15:30 olsun'));
    await waitFor(find.text('Randevuyu iptal et'));
    expect(find.text('15:30'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('Bakım önerileri'), 300, scrollable: find.byType(Scrollable).first);
    expect(find.text('Genel bilgilendirmedir; hekiminin söyledikleri önceliklidir.'), findsOneWidget);
  });
}
