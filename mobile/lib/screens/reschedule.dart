import 'package:flutter/material.dart';

import '../api.dart';
import '../theme.dart';
import '../widgets.dart';

/// Var olan randevuyu başka bir güne ya da saate taşır.
class RescheduleScreen extends StatefulWidget {
  const RescheduleScreen({super.key, required this.appointment});
  final Appointment appointment;

  @override
  State<RescheduleScreen> createState() => _RescheduleScreenState();
}

class _RescheduleScreenState extends State<RescheduleScreen> {
  List<DaySummary> _days = [];
  List<String>? _slots;
  String? _date, _time, _error;
  bool _anyDoctor = false, _busy = false;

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
    final id = widget.appointment.id;
    try {
      final days = await Api.rescheduleDays(id, _anyDoctor);
      var date = _date;
      if (!days.any((d) => d.date == date && d.freeCount > 0)) {
        date = days.where((d) => d.freeCount > 0).firstOrNull?.date;
      }
      final slots = date == null ? <String>[] : await Api.rescheduleSlots(id, date, _anyDoctor);
      _days = days;
      _date = date;
      _slots = slots;
      if (!slots.contains(_time)) _time = null;
    } on ApiException catch (e) {
      _error = e.message;
    }
    if (mounted) setState(() {});
  }

  Future<void> _save() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await Api.reschedule(widget.appointment.id, _date!, _time!, _anyDoctor);
      if (mounted) Navigator.pop(context, true);
      return;
    } on ApiException catch (e) {
      _error = e.message;
      await _load();
    }
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final a = widget.appointment;
    final slots = _slots;
    return Scaffold(
      appBar: AppBar(backgroundColor: C.porcelain, title: const Text('Saati değiştir')),
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.all(20), children: [
          Text('Yeni saat seç', style: display(32)),
          const SizedBox(height: 6),
          Text('Şu an: ${longDate(a.date)}, ${a.start} · ${a.serviceName}', style: const TextStyle(color: C.muted)),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Diğer hekimlerin saatlerini de göster'),
            value: _anyDoctor,
            onChanged: (v) {
              setState(() {
                _anyDoctor = v;
                _time = null;
              });
              _load();
            },
          ),
          if (_error != null) ErrorBox(_error!),
          DayStrip(
            days: _days,
            selected: _date,
            onPick: (date) {
              setState(() {
                _date = date;
                _time = null;
                _slots = null;
                _error = null;
              });
              _load();
            },
          ),
          if (slots == null)
            const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator()))
          else
            SlotGrid(date: _date, slots: slots, selected: _time, onPick: (t) => setState(() => _time = t)),
          if (slots != null && slots.isEmpty) const Padding(padding: EdgeInsets.only(top: 20), child: Text('Uygun saat kalmadı.')),
          const SizedBox(height: 16),
          const Text('Yeni saat kliniğin onayına düşer.', style: TextStyle(color: C.muted)),
        ]),
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 8),
          child: FilledButton(
            onPressed: _time == null || _busy ? null : _save,
            child: Text(_time == null ? 'Bir saat seç' : '${longDate(_date!)} $_time olsun'),
          ),
        ),
      ),
    );
  }
}
