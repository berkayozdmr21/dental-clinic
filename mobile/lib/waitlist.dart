import 'package:flutter/material.dart';

import 'api.dart';
import 'family.dart';
import 'screens/account.dart';
import 'theme.dart';
import 'widgets.dart';

/// Seçilen gün doluysa bekleme listesine ekleme kartı.
class JoinWaitlist extends StatefulWidget {
  const JoinWaitlist({super.key, required this.serviceId, required this.doctorId, required this.date});
  final int serviceId;
  final int? doctorId;
  final String date;

  @override
  State<JoinWaitlist> createState() => _JoinWaitlistState();
}

class _JoinWaitlistState extends State<JoinWaitlist> {
  int? _memberId;
  String? _error;
  bool _joined = false;

  Future<void> _join() async {
    try {
      await Api.joinWaitlist(widget.serviceId, widget.doctorId, widget.date, _memberId);
      if (mounted) setState(() { _joined = true; _error = null; });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  @override
  Widget build(BuildContext context) => Tile(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Bu gün dolu.', style: display(22)),
          const SizedBox(height: 4),
          if (_joined)
            const Text('Listeye alındın. Yer açılırsa Randevularım sekmesinde görürsün.')
          else if (Api.userName.value == null) ...[
            const Text('Yer açılırsa haber vermemiz için giriş yap.'),
            const SizedBox(height: 10),
            const AuthForm(),
          ] else ...[
            const Text('Yer açılırsa haber verelim mi?'),
            const SizedBox(height: 10),
            PersonPicker(value: _memberId, onChanged: (id) => setState(() => _memberId = id)),
            const SizedBox(height: 10),
            FilledButton(onPressed: _join, child: const Text('Bekleme listesine ekle')),
          ],
          if (_error != null) ErrorBox(_error!),
        ]),
      );
}
