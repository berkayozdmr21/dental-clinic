import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

import '../theme.dart';
import '../widgets.dart';

/// İki dakikalık fırçalama: ağız dört bölge, her biri 30 saniye.
class BrushingScreen extends StatefulWidget {
  const BrushingScreen({super.key});

  static const total = Duration(minutes: 2);
  static const zones = ['Sağ üst', 'Sol üst', 'Sol alt', 'Sağ alt'];

  /// Geçen süreye göre bölge (0–3).
  static int zoneAt(Duration elapsed) => (elapsed.inSeconds ~/ 30).clamp(0, 3);

  @override
  State<BrushingScreen> createState() => _BrushingScreenState();
}

class _BrushingScreenState extends State<BrushingScreen> with SingleTickerProviderStateMixin {
  // Erişilebilirlikte animasyon kapalı olsa da sayaç gerçek süreyle ilerlemeli.
  late final _clock = AnimationController(vsync: this, duration: BrushingScreen.total, animationBehavior: AnimationBehavior.preserve)
    ..addListener(_tick)
    ..addStatusListener((status) {
      if (status == AnimationStatus.completed) {
        HapticFeedback.heavyImpact();
        _awake(false);
        setState(() {});
      }
    });
  int _zone = 0;

  Duration get _elapsed => BrushingScreen.total * _clock.value;

  void _tick() {
    final zone = BrushingScreen.zoneAt(_elapsed);
    if (zone != _zone) {
      HapticFeedback.mediumImpact(); // bölge değişti
      _zone = zone;
    }
  }

  /// Sayaç çalışırken ekran kapanmasın.
  void _awake(bool on) => WakelockPlus.toggle(enable: on).catchError((_) {});

  void _toggle() {
    setState(() {
      if (_clock.isAnimating) {
        _clock.stop();
        _awake(false);
      } else {
        if (_clock.isCompleted) _clock.value = 0;
        _clock.forward();
        _awake(true);
      }
    });
  }

  @override
  void dispose() {
    _awake(false);
    _clock.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.light,
        child: Scaffold(
          backgroundColor: C.ink,
          appBar: AppBar(backgroundColor: C.ink, foregroundColor: Colors.white, title: const Text('Fırçalama sayacı')),
          body: SafeArea(
            child: AnimatedBuilder(
              animation: _clock,
              builder: (_, __) {
                final left = BrushingScreen.total - _elapsed;
                final seconds = (left.inMilliseconds / 1000).ceil();
                final done = _clock.isCompleted;
                final started = _clock.value > 0;
                return Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    Text('${seconds ~/ 60}:${(seconds % 60).toString().padLeft(2, '0')}', textAlign: TextAlign.center, style: display(64, color: Colors.white)),
                    Text(
                      done ? 'Tertemiz! Gülümse.' : started ? '${BrushingScreen.zones[_zone]} dişler' : 'Hazır olunca başla.',
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: C.lime, fontSize: 20, fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 12),
                    Expanded(
                      child: CustomPaint(
                        painter: done
                            ? ToothPainter(twinkle: _clock.value)
                            : _MouthPainter(zone: started ? _zone : -1, finished: started ? _zone : 0, phase: _elapsed.inMilliseconds / 500),
                      ),
                    ),
                    const SizedBox(height: 12),
                    const Text('Küçük dairesel hareketlerle, bastırmadan fırçala.', textAlign: TextAlign.center, style: TextStyle(color: C.soft)),
                    const SizedBox(height: 16),
                    FilledButton(
                      style: FilledButton.styleFrom(backgroundColor: C.lime, foregroundColor: C.ink),
                      onPressed: _toggle,
                      child: Text(_clock.isAnimating ? 'Duraklat' : done ? 'Yeniden başla' : started ? 'Devam et' : 'Başla'),
                    ),
                  ]),
                );
              },
            ),
          ),
        ),
      );
}

/// Üst ve alt diş kavisi; çalışılan bölge parlar.
class _MouthPainter extends CustomPainter {
  _MouthPainter({required this.zone, required this.finished, required this.phase});
  final int zone, finished;
  final double phase;

  @override
  void paint(Canvas canvas, Size size) {
    final width = math.min(size.width, size.height * 0.85);
    final center = Offset(size.width / 2, size.height / 2);
    final rx = width * 0.4, ry = width * 0.42, gap = width * 0.08;
    // Sıra: sağ üst, sol üst, sol alt, sağ alt. Ekran ayna gibidir: kullanıcının sağı ekranın sağında.
    const quadrants = [(1.0, -1.0), (-1.0, -1.0), (-1.0, 1.0), (1.0, 1.0)];
    for (var q = 0; q < 4; q++) {
      final (sx, sy) = quadrants[q];
      for (var i = 0; i < 6; i++) {
        final angle = (i + 0.5) / 6 * math.pi / 2; // 0: orta (ön), 90°: arka
        final at = center + Offset(sx * rx * math.sin(angle), sy * (gap + ry * math.cos(angle)));
        final active = q == zone;
        final bounce = active ? math.sin(phase * math.pi + i) * width * 0.008 : 0.0;
        final radius = width * (0.04 + i * 0.004);
        canvas.drawRRect(
          RRect.fromRectAndRadius(Rect.fromCircle(center: at + Offset(0, bounce), radius: radius), Radius.circular(radius * 0.55)),
          Paint()..color = active ? C.lime : q < finished ? const Color(0xFFF7FAF6) : C.ink2,
        );
      }
    }
  }

  @override
  bool shouldRepaint(_MouthPainter old) => old.zone != zone || old.finished != finished || old.phase != phase;
}
