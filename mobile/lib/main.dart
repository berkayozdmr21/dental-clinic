import 'dart:async';

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'api.dart';
import 'screens/account.dart';
import 'screens/appointments.dart';
import 'screens/booking.dart';
import 'screens/home.dart';
import 'theme.dart';
import 'widgets.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Api.restore();
  unawaited(Api.listen());
  runApp(const MineApp());
}

class MineApp extends StatelessWidget {
  const MineApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Mine',
        debugShowCheckedModeBanner: false,
        theme: buildTheme(),
        // Simülatör ve tabletlerde fareyle sürükleyerek de kaydırılabilsin.
        scrollBehavior: const MaterialScrollBehavior().copyWith(dragDevices: PointerDeviceKind.values.toSet()),
        home: const Splash(),
      );
}

/// Açılışta diş çizilir, sonra uygulamaya geçilir.
class Splash extends StatefulWidget {
  const Splash({super.key});

  @override
  State<Splash> createState() => _SplashState();
}

class _SplashState extends State<Splash> with SingleTickerProviderStateMixin {
  late final _controller = AnimationController(vsync: this, duration: const Duration(milliseconds: 1900))
    ..forward().whenComplete(_enter);

  void _enter() {
    if (!mounted) return;
    Navigator.of(context).pushReplacement(PageRouteBuilder(
      transitionDuration: const Duration(milliseconds: 600),
      pageBuilder: (_, __, ___) => const Shell(),
      transitionsBuilder: (_, animation, __, child) => FadeTransition(opacity: animation, child: child),
    ));
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: C.ink,
        body: Center(
          child: AnimatedBuilder(
            animation: _controller,
            builder: (_, __) => Column(mainAxisSize: MainAxisSize.min, children: [
              CustomPaint(size: const Size.square(200), painter: ToothPainter(draw: Curves.easeInOut.transform(_controller.value), twinkle: _controller.value)),
              const SizedBox(height: 16),
              Opacity(opacity: _controller.value, child: Text('mine.', style: display(40, color: Colors.white))),
            ]),
          ),
        ),
      );
}

class Shell extends StatefulWidget {
  const Shell({super.key});

  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> {
  int _tab = 0;

  Future<void> _book({int? serviceId, int? doctorId, String? note}) async {
    final toList = await Navigator.of(context).push<bool>(
        MaterialPageRoute(builder: (_) => BookingScreen(serviceId: serviceId, doctorId: doctorId, note: note)));
    if (toList == true && mounted) setState(() => _tab = 1);
  }

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
      // Ana sayfanın üstü koyu, diğer sekmeler açık renk.
      value: _tab == 0 ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      child: Scaffold(
        body: AnimatedSwitcher(
          duration: const Duration(milliseconds: 300),
          child: KeyedSubtree(
            key: ValueKey(_tab),
            child: switch (_tab) {
              0 => HomeScreen(onBook: _book, onShowAppointments: () => setState(() => _tab = 1)),
              1 => AppointmentsScreen(onBook: _book),
              _ => const AccountScreen(),
            },
          ),
        ),
        bottomNavigationBar: NavigationBar(
          selectedIndex: _tab,
          onDestinationSelected: (i) => setState(() => _tab = i),
          destinations: const [
            NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Ana sayfa'),
            NavigationDestination(icon: Icon(Icons.event_outlined), selectedIcon: Icon(Icons.event), label: 'Randevularım'),
            NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person), label: 'Hesap'),
          ],
        ),
      ));
}
