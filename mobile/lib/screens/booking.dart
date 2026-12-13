import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../api.dart';
import '../theme.dart';
import '../family.dart';
import '../waitlist.dart';
import '../widgets.dart';
import 'account.dart';

/// Dört adım: tedavi → hekim → zaman → onay.
class BookingScreen extends StatefulWidget {
  const BookingScreen({super.key, this.serviceId, this.doctorId, this.note});
  final int? serviceId, doctorId;

  /// Ağrı kartından gelindiyse şikâyet; doğrudan saat seçimine geçilir.
  final String? note;

  @override
  State<BookingScreen> createState() => _BookingScreenState();
}

class _BookingScreenState extends State<BookingScreen> {
  final _note = TextEditingController();
  List<Service> _services = [];
  List<Doctor> _doctors = [];
  List<DaySummary> _days = [];
  List<String>? _slots;
  int _step = 0;
  int? _serviceId, _doctorId;
  String? _date, _time, _error;
  bool _busy = false;
  int? _memberId;
  Appointment? _done;

  Service? get _service => _services.where((s) => s.id == _serviceId).firstOrNull;

  @override
  void initState() {
    super.initState();
    _serviceId = widget.serviceId;
    _doctorId = widget.doctorId;
    if (_serviceId != null) _step = _doctorId != null || widget.note != null ? 2 : 1;
    _note.text = widget.note ?? '';
    Api.changes.addListener(_refresh);
    _start();
  }

  @override
  void dispose() {
    Api.changes.removeListener(_refresh);
    _note.dispose();
    super.dispose();
  }

  Future<void> _start() async {
    await _guard(() async {
      _services = await Api.services();
      _doctors = await Api.doctors();
      if (_step == 2) await _loadTimes();
    });
  }

  Future<void> _guard(Future<void> Function() action) async {
    try {
      await action();
    } on ApiException catch (e) {
      _error = e.message;
    }
    if (mounted) setState(() {});
  }

  /// Gün şeridi ve seçili günün saatleri.
  Future<void> _loadTimes() async {
    final serviceId = _serviceId!;
    final days = await Api.days(serviceId, _doctorId);
    var date = _date;
    // Kullanıcının seçtiği dolu gün korunur (bekleme listesi için).
    if (!days.any((d) => d.date == date && !d.isClosed)) {
      date = days.where((d) => d.freeCount > 0).firstOrNull?.date;
    }
    final slots = date == null ? <String>[] : await Api.slots(serviceId, _doctorId, date);
    _days = days;
    _date = date;
    _slots = slots;
    if (_time != null && !slots.contains(_time)) {
      _time = null;
      if (_step == 3) {
        _step = 2;
        _error = 'Seçtiğin saat az önce doldu. Başka bir saat seç.';
      }
    }
  }

  /// Başkası randevu alınca saatler kendiliğinden güncellenir.
  void _refresh() {
    if (_done == null && _step >= 2 && !_busy) {
      _guard(_loadTimes);
    } else if (mounted) {
      setState(() {});
    }
  }

  void _go(int step) {
    HapticFeedback.selectionClick();
    setState(() {
      _step = step;
      _error = null;
    });
    if (step == 2) _guard(_loadTimes);
  }

  Future<void> _pickDate(String date) async {
    setState(() {
      _date = date;
      _time = null;
      _slots = null;
      _error = null;
    });
    await _guard(_loadTimes);
  }

  Future<void> _confirm() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      _done = await Api.book(_serviceId!, _doctorId, _date!, _time!, _note.text, _memberId);
      HapticFeedback.mediumImpact();
    } on ApiException catch (e) {
      _error = e.message;
      await _guard(_loadTimes);
    }
    _busy = false;
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final done = _done;
    if (done != null) return _success(done);
    return PopScope(
      canPop: _step == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _go(_step - 1);
      },
      child: Scaffold(
        appBar: AppBar(
          backgroundColor: C.porcelain,
          leading: IconButton(
            icon: const Icon(Icons.arrow_back),
            tooltip: 'Geri',
            onPressed: () => _step == 0 ? Navigator.pop(context) : _go(_step - 1),
          ),
          title: Row(children: [
            for (var i = 0; i < 4; i++)
              Expanded(
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 350),
                  height: 6,
                  margin: const EdgeInsets.symmetric(horizontal: 3),
                  decoration: BoxDecoration(color: i <= _step ? C.ink : C.line, borderRadius: BorderRadius.circular(3)),
                ),
              ),
          ]),
        ),
        body: SafeArea(
          child: AnimatedSwitcher(
            duration: const Duration(milliseconds: 300),
            transitionBuilder: (child, a) => FadeTransition(
              opacity: a,
              child: SlideTransition(position: Tween(begin: const Offset(0.08, 0), end: Offset.zero).animate(a), child: child),
            ),
            child: ListView(
              key: ValueKey(_step),
              padding: const EdgeInsets.all(20),
              children: [
                if (_error != null) ErrorBox(_error!, onRetry: _services.isEmpty ? _start : null),
                ...switch (_step) { 0 => _serviceStep(), 1 => _doctorStep(), 2 => _timeStep(), _ => _confirmStep() },
              ],
            ),
          ),
        ),
        bottomNavigationBar: _step == 2
            ? SafeArea(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 8),
                  child: FilledButton(onPressed: _time == null ? null : () => _go(3), child: Text(_time == null ? 'Bir saat seç' : '$_time ile devam et')),
                ),
              )
            : null,
      ),
    );
  }

  List<Widget> _serviceStep() => [
        Text('Ne için geliyorsun?', style: display(32)),
        const SizedBox(height: 16),
        if (_services.where(isExam).firstOrNull case final exam?) ...[
          PainCard(onPick: (note) {
            _serviceId = exam.id;
            _doctorId = null;
            _time = null;
            _slots = null;
            _note.text = note;
            _go(2);
          }),
          const SizedBox(height: 14),
        ],
        for (final (i, s) in _services.indexed)
          Rise(
            index: i,
            child: Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Tile(
                onTap: () {
                  _serviceId = s.id;
                  _time = null;
                  _go(1);
                },
                child: Row(children: [
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(s.name, style: display(20)),
                      const SizedBox(height: 4),
                      Text(s.description, style: const TextStyle(color: C.muted)),
                    ]),
                  ),
                  const SizedBox(width: 12),
                  Text('${s.minutes} dk', style: const TextStyle(fontWeight: FontWeight.w700)),
                ]),
              ),
            ),
          ),
      ];

  List<Widget> _doctorStep() {
    Widget option(int? id, Widget avatar, String title, String subtitle, int index) => Rise(
          index: index,
          child: Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Tile(
              onTap: () {
                _doctorId = id;
                _time = null;
                _slots = null;
                _go(2);
              },
              child: Row(children: [
                avatar,
                const SizedBox(width: 14),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(title, style: display(20)),
                    Text(subtitle, style: const TextStyle(color: C.muted)),
                  ]),
                ),
              ]),
            ),
          ),
        );
    return [
      Text('Kimle görüşmek istersin?', style: display(32)),
      const SizedBox(height: 16),
      option(null, const CircleAvatar(radius: 26, backgroundColor: C.lime, child: Icon(Icons.auto_awesome, color: C.ink)), 'Fark etmez', 'En uygun hekim atanır.', 0),
      for (final (i, d) in _doctors.indexed)
        option(d.id, CircleAvatar(radius: 26, backgroundColor: Color(d.color), foregroundColor: Colors.white, child: Text(d.initials)), d.name, d.specialty, i + 1),
    ];
  }

  List<Widget> _timeStep() {
    final slots = _slots;
    return [
      Text('Ne zaman?', style: display(32)),
      const SizedBox(height: 16),
      DayStrip(days: _days, selected: _date, onPick: _pickDate, allowFull: true),
      if (slots == null && _error == null) const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator())),
      if (slots != null)
        SlotGrid(
          date: _date,
          slots: slots,
          selected: _time,
          onPick: (t) => setState(() => _time = t),
        ),
      if (slots != null && slots.isEmpty && _date != null)
        Padding(
          padding: const EdgeInsets.only(top: 20),
          child: JoinWaitlist(key: ValueKey('$_date $_serviceId $_doctorId'), serviceId: _serviceId!, doctorId: _doctorId, date: _date!),
        ),
    ];
  }

  List<Widget> _confirmStep() => [
        Text('Son bir bakış.', style: display(32)),
        const SizedBox(height: 16),
        Container(
          padding: const EdgeInsets.all(24),
          decoration: BoxDecoration(color: C.ink, borderRadius: BorderRadius.circular(28)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(_time ?? '', style: display(52, color: Colors.white)),
            Text(_date == null ? '' : longDate(_date!), style: const TextStyle(color: Colors.white, fontSize: 17)),
            const SizedBox(height: 6),
            Text('${_service?.name ?? ''} · ${_doctors.where((d) => d.id == _doctorId).firstOrNull?.name ?? 'Uygun hekim'}', style: const TextStyle(color: C.soft)),
          ]),
        ),
        const SizedBox(height: 20),
        if (Api.userName.value == null) ...[
          const Text('Randevuyu kaydetmek için giriş yap ya da hesap oluştur.'),
          const SizedBox(height: 12),
          const AuthForm(),
        ] else ...[
          PersonPicker(value: _memberId, onChanged: (id) => setState(() => _memberId = id)),
          const SizedBox(height: 14),
          TextField(controller: _note, maxLength: 300, maxLines: 3, decoration: const InputDecoration(labelText: 'Hekime not (isteğe bağlı)')),
          const SizedBox(height: 8),
          FilledButton(onPressed: _busy || _time == null ? null : _confirm, child: Text(_busy ? 'Kaydediliyor…' : 'Randevuyu onayla')),
        ],
      ];

  Widget _success(Appointment a) => Scaffold(
        backgroundColor: C.ink,
        body: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(28),
            child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              TweenAnimationBuilder<double>(
                tween: Tween(begin: 0, end: 1),
                duration: const Duration(milliseconds: 1300),
                builder: (_, t, __) => SizedBox(height: 200, child: CustomPaint(painter: ToothPainter(draw: t, twinkle: t))),
              ),
              const SizedBox(height: 28),
              Text('Randevun alındı.', textAlign: TextAlign.center, style: display(34, color: Colors.white)),
              const SizedBox(height: 10),
              Text('${longDate(a.date)}, ${a.start}\n${a.doctorName}', textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 18)),
              const SizedBox(height: 10),
              const Text('Klinik onaylayınca durum kendiliğinden güncellenir.', textAlign: TextAlign.center, style: TextStyle(color: C.soft)),
              const SizedBox(height: 32),
              FilledButton(
                style: FilledButton.styleFrom(backgroundColor: C.lime, foregroundColor: C.ink),
                onPressed: () => Navigator.pop(context, true),
                child: const Text('Randevularıma git'),
              ),
            ]),
          ),
        ),
      );
}
