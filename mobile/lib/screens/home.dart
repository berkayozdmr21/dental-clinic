import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../theme.dart';
import '../widgets.dart';
import 'brushing.dart';

typedef BookCallback = void Function({int? serviceId, int? doctorId, String? note});

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key, required this.onBook, required this.onShowAppointments});
  final BookCallback onBook;
  final VoidCallback onShowAppointments;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final _scroll = ScrollController();
  List<Service> _services = [];
  List<Doctor> _doctors = [];
  Appointment? _next;
  Clinic? _clinic;
  String? _error;

  @override
  void initState() {
    super.initState();
    Api.changes.addListener(_load);
    _load();
  }

  @override
  void dispose() {
    Api.changes.removeListener(_load);
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final services = await Api.services();
      final doctors = await Api.doctors();
      final clinic = await Api.clinic();
      Appointment? next;
      if (Api.userName.value != null) {
        final open = (await Api.mine()).where((a) => a.isOpen).toList();
        next = open.isEmpty ? null : open.last;
        await Api.waitlist(); // yer açıldıysa bildirilir
      }
      if (!mounted) return;
      setState(() {
        _services = services;
        _doctors = doctors;
        _clinic = clinic;
        _next = next;
        _error = null;
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final top = MediaQuery.paddingOf(context).top;
    // Sayfa kayınca saat ve pil yazıları içeriğin üstüne binmesin diye üstte sabit koyu şerit.
    return Stack(children: [RefreshIndicator(
        onRefresh: _load,
        child: CustomScrollView(controller: _scroll, physics: const AlwaysScrollableScrollPhysics(), slivers: [
          SliverToBoxAdapter(child: _hero(top)),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(20, 24, 20, 32),
            sliver: SliverList.list(children: [
              if (_error != null) ErrorBox(_error!, onRetry: _load),
              if (_services.where(isExam).firstOrNull case final exam?) ...[
                PainCard(onPick: (note) => widget.onBook(serviceId: exam.id, note: note)),
                const SizedBox(height: 24),
              ],
              Text('Tedaviler', style: display(24)),
              const SizedBox(height: 12),
              GridView.count(
                crossAxisCount: 2,
                shrinkWrap: true,
                padding: EdgeInsets.zero,
                physics: const NeverScrollableScrollPhysics(),
                mainAxisSpacing: 12,
                crossAxisSpacing: 12,
                childAspectRatio: 1.9,
                children: [
                  for (final (i, s) in _services.indexed)
                    Rise(
                      index: i,
                      child: Tile(
                        color: i == 0 ? C.lime : Colors.white,
                        padding: const EdgeInsets.all(14),
                        onTap: () => widget.onBook(serviceId: s.id),
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Expanded(child: Text(s.name, maxLines: 3, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700))),
                          Text('${s.minutes} dk', style: const TextStyle(color: C.muted)),
                        ]),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 28),
              Text('Hekimler', style: display(24)),
              const SizedBox(height: 12),
              for (final (i, d) in _doctors.indexed)
                Rise(
                  index: i + 3,
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Tile(
                      onTap: () => widget.onBook(doctorId: d.id),
                      child: Row(children: [
                        CircleAvatar(radius: 26, backgroundColor: Color(d.color), foregroundColor: Colors.white, child: Text(d.initials, style: const TextStyle(fontWeight: FontWeight.w700))),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(d.name, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
                            Text(d.specialty, style: const TextStyle(color: C.muted)),
                          ]),
                        ),
                        const Icon(Icons.arrow_forward, color: C.teal),
                      ]),
                    ),
                  ),
                ),
              const SizedBox(height: 12),
              Tile(
                color: C.ink,
                onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const BrushingScreen())),
                child: Row(children: [
                  const Icon(Icons.timer_outlined, color: C.lime, size: 32),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('Fırçalama sayacı', style: display(20, color: Colors.white)),
                      const Text('2 dakika, dört bölge.', style: TextStyle(color: C.soft)),
                    ]),
                  ),
                  const Icon(Icons.arrow_forward, color: Colors.white),
                ]),
              ),
              if (_clinic case final clinic?) ...[
                const SizedBox(height: 18),
                _contact(clinic),
              ],
            ]),
          ),
        ]),
      ),
      Positioned(top: 0, left: 0, right: 0, height: top, child: const ColoredBox(color: C.ink)),
    ]);
  }

  Future<void> _open(Uri uri, String fallback) async {
    var opened = false;
    try {
      opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
    } catch (_) {
      // Simülatör ya da arama uygulaması olmayan cihaz.
    }
    if (!opened && mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(fallback)));
  }

  Widget _contact(Clinic clinic) => Tile(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Bize ulaş', style: display(24)),
          const SizedBox(height: 6),
          Text(clinic.address),
          const SizedBox(height: 12),
          FilledButton.icon(
            onPressed: () => _open(Uri(scheme: 'tel', path: clinic.phone.replaceAll(' ', '')), clinic.phone),
            icon: const Icon(Icons.call),
            label: Text(clinic.phone),
          ),
          if (clinic.mapUrl.isNotEmpty) ...[
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: () => _open(Uri.parse(clinic.mapUrl), clinic.address),
              style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
              icon: const Icon(Icons.map_outlined),
              label: const Text('Yol tarifi'),
            ),
          ],
          const SizedBox(height: 12),
          for (final (day, time) in clinic.hours)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 2),
              child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                Text(day, style: const TextStyle(color: C.muted)),
                Text(time, style: const TextStyle(fontWeight: FontWeight.w600)),
              ]),
            ),
        ]),
      );

  Widget _hero(double top) {
    final next = _next;
    return Container(
      decoration: const BoxDecoration(color: C.ink, borderRadius: BorderRadius.vertical(bottom: Radius.circular(36))),
      padding: EdgeInsets.fromLTRB(24, top + 12, 24, 24),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text.rich(TextSpan(text: 'mine', children: const [TextSpan(text: '.', style: TextStyle(color: C.lime))]), style: display(28, color: Colors.white)),
        SizedBox(
          height: 130,
          child: Row(children: [
            Expanded(child: FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: Text('Gülüşün\nsaati belli.', style: display(38, color: Colors.white)))),
            // Kaydırdıkça diş döner ve küçülür.
            AnimatedBuilder(
              animation: _scroll,
              child: const FloatingTooth(size: 115),
              builder: (_, child) {
                final offset = _scroll.hasClients ? _scroll.offset.clamp(0, 260).toDouble() : 0.0;
                return Transform.rotate(angle: offset / 220, child: Transform.scale(scale: 1 - offset / 600, child: child));
              },
            ),
          ]),
        ),
        const SizedBox(height: 8),
        Tile(
          color: C.lime,
          onTap: next == null ? () => widget.onBook() : widget.onShowAppointments,
          child: Row(children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: next == null
                  ? [Text('Randevu al', style: display(24)), const Text('Boş saati gör, seç, gel.')]
                  : [
                      Text('${soonLabel(next.date) == null ? 'Sıradaki randevun' : '${soonLabel(next.date)} randevun var'} · ${next.statusLabel}', style: const TextStyle(fontWeight: FontWeight.w600)),
                      const SizedBox(height: 4),
                      Text('${longDate(next.date)} · ${next.start}', style: display(22)),
                      Text('${next.doctorName} · ${next.serviceName}'),
                    ]),
            ),
            const Icon(Icons.arrow_forward),
          ]),
        ),
      ]),
    );
  }
}
