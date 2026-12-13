import 'package:flutter/material.dart';

import 'api.dart';
import 'theme.dart';
import 'widgets.dart';

/// Randevu kimin için: hesap sahibi (null) ya da bir aile üyesi.
class PersonPicker extends StatefulWidget {
  const PersonPicker({super.key, required this.value, required this.onChanged});
  final int? value;
  final ValueChanged<int?> onChanged;

  @override
  State<PersonPicker> createState() => _PersonPickerState();
}

class _PersonPickerState extends State<PersonPicker> {
  List<FamilyMember> _members = [];
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final members = await Api.family();
      if (mounted) setState(() => _members = members);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  Future<void> _add() async {
    var name = '';
    final entered = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Aile üyesi ekle'),
        content: TextField(autofocus: true, textCapitalization: TextCapitalization.words, onChanged: (v) => name = v, decoration: const InputDecoration(labelText: 'Ad soyad')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Vazgeç')),
          TextButton(onPressed: () => Navigator.pop(context, name), child: const Text('Ekle')),
        ],
      ),
    );
    if (entered == null) return;
    try {
      final member = await Api.addFamily(entered);
      await _load();
      _error = null;
      widget.onChanged(member.id);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('Kimin için?', style: TextStyle(color: C.muted, fontWeight: FontWeight.w600)),
        const SizedBox(height: 6),
        Wrap(spacing: 8, runSpacing: 4, children: [
          ChoiceChip(label: const Text('Kendim'), selected: widget.value == null, selectedColor: C.lime, onSelected: (_) => widget.onChanged(null)),
          for (final m in _members)
            ChoiceChip(label: Text(m.name), selected: widget.value == m.id, selectedColor: C.lime, onSelected: (_) => widget.onChanged(m.id)),
          ActionChip(avatar: const Icon(Icons.add, size: 18), label: const Text('Aile üyesi'), onPressed: _add),
        ]),
        if (_error != null) ErrorBox(_error!),
      ]);
}

/// Hesap sekmesindeki aile listesi.
class FamilyList extends StatefulWidget {
  const FamilyList({super.key});

  @override
  State<FamilyList> createState() => _FamilyListState();
}

class _FamilyListState extends State<FamilyList> {
  List<FamilyMember> _members = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load([Future<void>? first]) async {
    try {
      await first;
      final members = await Api.family();
      if (mounted) setState(() => _members = members);
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  @override
  Widget build(BuildContext context) => _members.isEmpty
      ? const SizedBox.shrink()
      : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Aile üyeleri', style: display(22)),
          const SizedBox(height: 8),
          for (final m in _members)
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(m.name),
              trailing: TextButton(onPressed: () => _load(Api.removeFamily(m.id)), child: const Text('Kaldır')),
            ),
          const SizedBox(height: 16),
        ]);
}
