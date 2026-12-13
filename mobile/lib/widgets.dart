import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'api.dart';
import 'theme.dart';

/// Web'deki diş çiziminin aynısı (200×240 koordinat).
Path toothPath() => Path()
  ..moveTo(100, 30)
  ..cubicTo(80, 12, 40, 10, 26, 40)
  ..cubicTo(14, 66, 24, 96, 34, 118)
  ..cubicTo(42, 138, 42, 170, 50, 200)
  ..cubicTo(55, 220, 70, 228, 76, 206)
  ..cubicTo(82, 184, 82, 150, 100, 150)
  ..cubicTo(118, 150, 118, 184, 124, 206)
  ..cubicTo(130, 228, 145, 220, 150, 200)
  ..cubicTo(158, 170, 158, 138, 166, 118)
  ..cubicTo(176, 96, 186, 66, 174, 40)
  ..cubicTo(160, 10, 120, 12, 100, 30)
  ..close();

/// [draw] 0→1 arasında kontur çizilir, ardından diş dolar ve parlar.
class ToothPainter extends CustomPainter {
  ToothPainter({this.draw = 1, this.twinkle = 0, this.color = const Color(0xFFF7FAF6), this.sparkles = true});

  final double draw, twinkle;
  final Color color;
  final bool sparkles;

  @override
  void paint(Canvas canvas, Size size) {
    final scale = math.min(size.width / 240, size.height / 250);
    canvas.translate((size.width - 200 * scale) / 2, (size.height - 240 * scale) / 2);
    canvas.scale(scale);
    final path = toothPath();

    final outline = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 5
      ..strokeCap = StrokeCap.round
      ..color = C.lime;
    for (final metric in path.computeMetrics()) {
      canvas.drawPath(metric.extractPath(0, metric.length * (draw / 0.65).clamp(0, 1)), outline);
    }

    final fill = ((draw - 0.55) / 0.45).clamp(0.0, 1.0);
    if (fill == 0) return;
    canvas.drawPath(path, Paint()..color = color.withValues(alpha: fill));
    final shine = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 9
      ..strokeCap = StrokeCap.round
      ..color = const Color(0xFFCBDDD6).withValues(alpha: fill);
    canvas.drawPath(Path()..moveTo(46, 48)..cubicTo(38, 62, 40, 84, 48, 98), shine);

    if (!sparkles) return;
    _sparkle(canvas, const Offset(196, 34), 18 * fill * (0.75 + 0.25 * math.sin(twinkle * math.pi * 2)));
    _sparkle(canvas, const Offset(4, 160), 11 * fill * (0.75 + 0.25 * math.cos(twinkle * math.pi * 2)));
  }

  void _sparkle(Canvas canvas, Offset c, double r) {
    final path = Path()..moveTo(c.dx, c.dy - r);
    for (final p in [Offset(r, 0), Offset(0, r), Offset(-r, 0), Offset(0, -r)]) {
      path.quadraticBezierTo(c.dx, c.dy, c.dx + p.dx, c.dy + p.dy);
    }
    canvas.drawPath(path, Paint()..color = C.lime);
  }

  @override
  bool shouldRepaint(ToothPainter old) => old.draw != draw || old.twinkle != twinkle || old.color != color;
}

/// Hafifçe süzülen diş.
class FloatingTooth extends StatefulWidget {
  const FloatingTooth({super.key, this.size = 160});
  final double size;

  @override
  State<FloatingTooth> createState() => _FloatingToothState();
}

class _FloatingToothState extends State<FloatingTooth> with SingleTickerProviderStateMixin {
  late final _controller = AnimationController(vsync: this, duration: const Duration(seconds: 4));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    MediaQuery.of(context).disableAnimations ? _controller.stop() : _controller.repeat();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
        child: AnimatedBuilder(
          animation: _controller,
          builder: (_, __) => Transform.translate(
            offset: Offset(0, math.sin(_controller.value * math.pi * 2) * 6),
            child: CustomPaint(size: Size.square(widget.size), painter: ToothPainter(twinkle: _controller.value)),
          ),
        ),
      );
}

/// Ekrana sırayla kayarak giren öğe.
class Rise extends StatelessWidget {
  const Rise({super.key, required this.child, this.index = 0});
  final Widget child;
  final int index;

  @override
  Widget build(BuildContext context) {
    final total = 420 + index * 60;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: Duration(milliseconds: total),
      curve: Interval(index * 60 / total, 1, curve: Curves.easeOutCubic),
      child: child,
      builder: (_, t, child) => Opacity(opacity: t, child: Transform.translate(offset: Offset(0, 24 * (1 - t)), child: child)),
    );
  }
}

/// Dokununca hafif küçülen beyaz kart.
class Tile extends StatefulWidget {
  const Tile({super.key, required this.child, this.onTap, this.color = Colors.white, this.padding = const EdgeInsets.all(18)});
  final Widget child;
  final VoidCallback? onTap;
  final Color color;
  final EdgeInsets padding;

  @override
  State<Tile> createState() => _TileState();
}

class _TileState extends State<Tile> {
  bool _down = false;

  @override
  Widget build(BuildContext context) => AnimatedScale(
        scale: _down ? 0.96 : 1,
        duration: const Duration(milliseconds: 120),
        child: Material(
          color: widget.color,
          borderRadius: BorderRadius.circular(22),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: widget.onTap,
            onHighlightChanged: (v) => setState(() => _down = v),
            child: Padding(padding: widget.padding, child: widget.child),
          ),
        ),
      );
}

class ErrorBox extends StatelessWidget {
  const ErrorBox(this.message, {super.key, this.onRetry});
  final String message;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: const Color(0xFFFFE3D6), borderRadius: BorderRadius.circular(16)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(message, style: const TextStyle(color: Color(0xFF8A2F12))),
          if (onRetry != null) TextButton(onPressed: onRetry, child: const Text('Tekrar dene')),
        ]),
      );
}

/// Ağrı randevuları ayrı bir tedavi değildir; muayene olarak açılır.
bool isExam(Service s) => s.name.toLowerCase().contains('muayene');

/// Neyi olduğunu bilmeyen hasta için kısa yol.
class PainCard extends StatelessWidget {
  const PainCard({super.key, required this.onPick});
  final ValueChanged<String> onPick;

  static const _choices = {
    'Diş ağrısı': 'Şikâyet: diş ağrısı',
    'Diş eti': 'Şikâyet: diş eti ağrısı / kanaması',
    'Bilmiyorum': 'Şikâyet: ağrı var, yeri belli değil',
  };

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: const Color(0xFFFFE3D6), borderRadius: BorderRadius.circular(24)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Ağrın mı var?', style: display(24)),
          const SizedBox(height: 4),
          const Text('Nedenini bilmene gerek yok, muayene açalım.'),
          const SizedBox(height: 8),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final MapEntry(key: label, value: note) in _choices.entries)
              FilledButton(
                onPressed: () => onPick(note),
                style: FilledButton.styleFrom(minimumSize: const Size(0, 44), padding: const EdgeInsets.symmetric(horizontal: 14), textStyle: const TextStyle(fontFamily: 'Figtree', fontWeight: FontWeight.w600, fontSize: 14)),
                child: Text(label),
              ),
          ]),
          const SizedBox(height: 8),
          const Text('Yüzde şişlik, ateş ya da durmayan kanama varsa beklemeden kliniği ara.', style: TextStyle(fontSize: 13, color: Color(0xFF8A2F12))),
        ]),
      );
}

/// Yatay gün şeridi.
class DayStrip extends StatelessWidget {
  const DayStrip({super.key, required this.days, required this.selected, required this.onPick, this.allowFull = false});

  /// Dolu günler de seçilebilsin (bekleme listesi için).
  final bool allowFull;
  final List<DaySummary> days;
  final String? selected;
  final ValueChanged<String> onPick;

  @override
  Widget build(BuildContext context) => SizedBox(
        height: 92,
        child: ListView.separated(
          scrollDirection: Axis.horizontal,
          itemCount: days.length,
          separatorBuilder: (_, __) => const SizedBox(width: 8),
          itemBuilder: (_, i) {
            final d = days[i];
            final on = d.date == selected;
            final color = on ? Colors.white : (d.freeCount == 0 ? C.muted.withValues(alpha: 0.5) : C.ink);
            return Semantics(
              button: true,
              selected: on,
              label: longDate(d.date),
              child: GestureDetector(
                onTap: d.isClosed || (!allowFull && d.freeCount == 0) ? null : () => onPick(d.date),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 250),
                  width: 66,
                  decoration: BoxDecoration(color: on ? C.ink : Colors.white, borderRadius: BorderRadius.circular(22)),
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Column(mainAxisSize: MainAxisSize.min, children: [
                      Text(shortDays[DateTime.parse(d.date).weekday - 1], style: TextStyle(color: color, fontSize: 13)),
                      Text('${DateTime.parse(d.date).day}', style: display(24, color: color)),
                      Text(d.isClosed ? 'Kapalı' : d.freeCount == 0 ? 'Dolu' : shortMonth(d.date), style: TextStyle(color: color, fontSize: 12)),
                    ]),
                  ),
                ),
              ),
            );
          },
        ),
      );
}

/// Boş saatler, öğleden önce ve sonra.
class SlotGrid extends StatelessWidget {
  const SlotGrid({super.key, required this.date, required this.slots, required this.selected, required this.onPick});
  final String? date, selected;
  final List<String> slots;
  final ValueChanged<String> onPick;

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        for (final (title, list) in [
          ('Öğleden önce', slots.where((t) => t.compareTo('12:00') < 0).toList()),
          ('Öğleden sonra', slots.where((t) => t.compareTo('12:00') >= 0).toList()),
        ])
          if (list.isNotEmpty) ...[
            Padding(padding: const EdgeInsets.fromLTRB(0, 20, 0, 10), child: Text(title, style: const TextStyle(color: C.muted, fontWeight: FontWeight.w600))),
            GridView.count(
              crossAxisCount: 3,
              shrinkWrap: true,
              padding: EdgeInsets.zero,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: 10,
              crossAxisSpacing: 10,
              childAspectRatio: 2,
              children: [
                for (final t in list)
                  Tile(
                    key: ValueKey('$date $t'),
                    color: t == selected ? C.lime : Colors.white,
                    padding: EdgeInsets.zero,
                    onTap: () {
                      HapticFeedback.selectionClick();
                      onPick(t);
                    },
                    child: Center(child: Text(t, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600))),
                  ),
              ],
            ),
          ],
      ]);
}
