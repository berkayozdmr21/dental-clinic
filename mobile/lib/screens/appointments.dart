import 'package:add_2_calendar/add_2_calendar.dart';
import 'package:flutter/material.dart';

import '../api.dart';
import '../theme.dart';
import '../widgets.dart';
import 'home.dart';
import 'reschedule.dart';

class AppointmentsScreen extends StatefulWidget {
  const AppointmentsScreen({super.key, required this.onBook});
  final BookCallback onBook;

  @override
  State<AppointmentsScreen> createState() => _AppointmentsScreenState();
}

class _AppointmentsScreenState extends State<AppointmentsScreen> {
  List<Appointment>? _items;
  List<Waiting> _waiting = [];
  List<Plan> _plans = [];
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
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final items = Api.userName.value == null ? <Appointment>[] : await Api.mine();
      final waiting = Api.userName.value == null ? <Waiting>[] : await Api.waitlist();
      final plans = Api.userName.value == null ? <Plan>[] : await Api.plans();
      if (mounted) setState(() { _items = items; _waiting = waiting; _plans = plans; _error = null; });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  Future<void> _cancel(Appointment a) async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Randevu iptal edilsin mi?'),
        content: Text('${longDate(a.date)}, ${a.start}'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Vazgeç')),
          TextButton(onPressed: () => Navigator.pop(context, true), child: const Text('İptal et', style: TextStyle(color: C.danger))),
        ],
      ),
    );
    if (yes != true) return;
    try {
      await Api.cancel(a.id);
      await _load();
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  /// Telefonun kendi takvim ekranını doldurulmuş olarak açar; kaydetmek hastaya kalır.
  Future<void> _addToCalendar(Appointment a) async {
    String? location;
    try {
      final clinic = await Api.clinic();
      location = '${clinic.name}, ${clinic.address}';
    } on ApiException {
      // Adres olmadan da eklenebilir.
    }
    try {
      await Add2Calendar.addEvent2Cal(Event(
        title: a.forName.isEmpty ? 'Diş randevusu' : 'Diş randevusu (${a.forName})',
        description: a.doctorName,
        location: location,
        // Klinik saati UTC+3'tür.
        startDate: DateTime.parse('${a.date}T${a.start}:00+03:00'),
        endDate: DateTime.parse('${a.date}T${a.end}:00+03:00'),
      ));
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Takvim açılamadı.')));
    }
  }

  Future<void> _attend(Appointment a) async {
    try {
      await Api.attend(a.id);
      await _load();
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final upcoming = (_items ?? []).where((a) => a.isOpen).toList().reversed.toList();
    final past = (_items ?? []).where((a) => !a.isOpen).toList();
    return SafeArea(
      child: RefreshIndicator(
        onRefresh: _load,
        child: ListView(padding: const EdgeInsets.all(20), physics: const AlwaysScrollableScrollPhysics(), children: [
          Text('Randevularım', style: display(34)),
          const SizedBox(height: 16),
          if (_error != null) ErrorBox(_error!, onRetry: _load),
          if (Api.userName.value == null)
            const Text('Randevularını görmek için Hesap sekmesinden giriş yap.')
          else if (_items != null && upcoming.isEmpty) ...[
            const Text('Yaklaşan randevun yok.'),
            const SizedBox(height: 12),
            FilledButton(onPressed: () => widget.onBook(), child: const Text('Randevu al')),
          ],
          for (final w in _waiting)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Tile(
                color: w.freeSlots > 0 ? C.lime : Colors.white,
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Text('Bekleme listesi · ${w.serviceName}', style: const TextStyle(fontWeight: FontWeight.w700)),
                  Text('${longDate(w.date)} · ${w.doctorName}'),
                  Text(w.freeSlots > 0 ? 'Yer açıldı!' : 'Henüz yer açılmadı.', style: const TextStyle(color: C.teal, fontWeight: FontWeight.w600)),
                  Row(children: [
                    if (w.freeSlots > 0)
                      TextButton(onPressed: () => widget.onBook(serviceId: w.serviceId, doctorId: w.doctorId), child: const Text('Randevu al')),
                    TextButton(
                      onPressed: () async {
                        try {
                          await Api.leaveWaitlist(w.id);
                          await _load();
                        } on ApiException catch (e) {
                          if (mounted) setState(() => _error = e.message);
                        }
                      },
                      child: const Text('Listeden çık'),
                    ),
                  ]),
                ]),
              ),
            ),
          for (final plan in _plans) Padding(padding: const EdgeInsets.only(bottom: 10), child: _plan(plan)),
          for (final (i, a) in upcoming.indexed) Rise(key: ValueKey(a.id), index: i, child: _ticket(a)),
          if (past.isNotEmpty) const Padding(padding: EdgeInsets.fromLTRB(0, 16, 0, 10), child: Text('Geçmiş', style: TextStyle(color: C.muted, fontWeight: FontWeight.w600))),
          for (final a in past)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Tile(
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Text('${longDate(a.date)} · ${a.serviceName}', style: const TextStyle(fontWeight: FontWeight.w700)),
                  Text('${a.doctorName} · ${a.statusLabel}${a.forName.isEmpty ? '' : ' · ${a.forName}'}', style: const TextStyle(color: C.muted)),
                  if (a.careTips.isNotEmpty) _care(a),
                ]),
              ),
            ),
        ]),
      ),
    );
  }

  /// Tamamlanan tedavinin bakım önerileri; son üç günün tedavisi açık gelir.
  Widget _care(Appointment a) => ExpansionTile(
        key: PageStorageKey('care-${a.id}'),
        tilePadding: EdgeInsets.zero,
        childrenPadding: EdgeInsets.zero,
        shape: const Border(),
        expandedCrossAxisAlignment: CrossAxisAlignment.start,
        initiallyExpanded: DateTime.parse(todayIso()).difference(DateTime.parse(a.date)).inDays <= 3,
        title: const Text('Bakım önerileri', style: TextStyle(color: C.teal, fontWeight: FontWeight.w600)),
        children: [
          for (final tip in a.careTips.split('\n'))
            Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('•  '), Expanded(child: Text(tip))]),
            ),
          const Text('Genel bilgilendirmedir; hekiminin söyledikleri önceliklidir.', style: TextStyle(color: C.muted, fontSize: 12)),
        ],
      );

  Widget _plan(Plan plan) {
    final done = plan.steps.where((s) => s.$2).length;
    return Tile(
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(plan.title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
        Text('${plan.patientName} · $done/${plan.steps.length} adım tamamlandı', style: const TextStyle(color: C.muted)),
        const SizedBox(height: 8),
        LinearProgressIndicator(value: done / plan.steps.length, minHeight: 10, borderRadius: BorderRadius.circular(5), color: C.teal, backgroundColor: C.porcelain),
        const SizedBox(height: 8),
        for (final (title, isDone) in plan.steps)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 2),
            child: Row(children: [
              Icon(isDone ? Icons.check_circle : Icons.circle_outlined, size: 18, color: isDone ? C.teal : C.muted),
              const SizedBox(width: 8),
              Expanded(child: Text(title)),
            ]),
          ),
      ]),
    );
  }

  Widget _ticket(Appointment a) => Container(
        margin: const EdgeInsets.only(bottom: 14),
        padding: const EdgeInsets.all(22),
        decoration: BoxDecoration(color: C.ink, borderRadius: BorderRadius.circular(28)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          AnimatedContainer(
            duration: const Duration(milliseconds: 400),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
            decoration: BoxDecoration(color: a.status == 'Pending' ? const Color(0xFFFFE9A8) : C.lime, borderRadius: BorderRadius.circular(12)),
            child: Text(a.statusLabel, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
          ),
          const SizedBox(height: 10),
          if (soonLabel(a.date) case final soon?) Text('$soon randevun var', style: const TextStyle(color: C.lime, fontSize: 18, fontWeight: FontWeight.w700)),
          Text(a.start, style: display(48, color: Colors.white)),
          Text('${longDate(a.date)} · ${a.serviceName}', style: const TextStyle(color: Colors.white, fontSize: 16)),
          Text(a.forName.isEmpty ? a.doctorName : '${a.doctorName} · ${a.forName} için', style: const TextStyle(color: C.soft)),
          TextButton.icon(
            onPressed: () => _addToCalendar(a),
            style: TextButton.styleFrom(foregroundColor: C.lime, padding: EdgeInsets.zero),
            icon: const Icon(Icons.event_available, size: 20),
            label: const Text('Takvime ekle'),
          ),
          if (a.canAttend) ...[
            const SizedBox(height: 12),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: C.lime, foregroundColor: C.ink, minimumSize: const Size.fromHeight(48)),
              onPressed: () => _attend(a),
              child: const Text('Geliyorum'),
            ),
          ],
          if (a.attending) const Padding(padding: EdgeInsets.only(top: 8), child: Text('✓ Geleceğini bildirdin', style: TextStyle(color: C.lime, fontWeight: FontWeight.w600))),
          if (a.canCancel) ...[
            const SizedBox(height: 12),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: C.lime, foregroundColor: C.ink, minimumSize: const Size.fromHeight(48)),
              onPressed: () async {
                final moved = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => RescheduleScreen(appointment: a)));
                if (moved == true) await _load();
              },
              child: const Text('Saati değiştir'),
            ),
            const SizedBox(height: 8),
            OutlinedButton(
              onPressed: () => _cancel(a),
              style: OutlinedButton.styleFrom(foregroundColor: Colors.white, minimumSize: const Size.fromHeight(48), side: const BorderSide(color: Color(0xFF3E6164))),
              child: const Text('Randevuyu iptal et'),
            ),
          ],
        ]),
      );
}
