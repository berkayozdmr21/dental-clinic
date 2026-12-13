import 'package:flutter/material.dart';

import '../api.dart';
import '../theme.dart';
import '../family.dart';
import '../widgets.dart';

/// Giriş / kayıt formu; hem Hesap sekmesinde hem randevunun son adımında kullanılır.
class AuthForm extends StatefulWidget {
  const AuthForm({super.key});

  @override
  State<AuthForm> createState() => _AuthFormState();
}

class _AuthFormState extends State<AuthForm> {
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();
  final _code = TextEditingController();
  bool _register = false, _reset = false, _busy = false, _consent = false;
  String? _error, _clinicPhone;

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    _password.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _toggleReset() async {
    setState(() {
      _reset = !_reset;
      _error = null;
      _password.clear();
    });
    if (!_reset || _clinicPhone != null) return;
    try {
      final phone = await Api.clinicPhone();
      if (mounted) setState(() => _clinicPhone = phone);
    } on ApiException {
      // Numara gösterilemese de kod girilebilir.
    }
  }

  Future<void> _submit() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await Api.authenticate(register: _register, fullName: _name.text, phone: _phone.text, password: _password.text, code: _reset ? _code.text : null, consent: _consent);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) => AutofillGroup(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (_reset)
            Padding(
              padding: const EdgeInsets.only(bottom: 14),
              child: Text('Kliniği ara${_clinicPhone == null ? '' : ' ($_clinicPhone)'}; sana 6 haneli bir kod verecekler.', style: const TextStyle(color: C.muted)),
            )
          else ...[
            SegmentedButton<bool>(
              segments: const [
                ButtonSegment(value: false, label: Text('Giriş yap')),
                ButtonSegment(value: true, label: Text('Kayıt ol')),
              ],
              selected: {_register},
              onSelectionChanged: (v) => setState(() {
                _register = v.first;
                _error = null;
              }),
            ),
            const SizedBox(height: 14),
          ],
          if (_register) ...[
            TextField(controller: _name, autofillHints: const [AutofillHints.name], textCapitalization: TextCapitalization.words, decoration: const InputDecoration(labelText: 'Ad soyad')),
            const SizedBox(height: 10),
          ],
          TextField(controller: _phone, keyboardType: TextInputType.phone, autofillHints: const [AutofillHints.telephoneNumber], decoration: const InputDecoration(labelText: 'Cep telefonu', hintText: '05XX XXX XX XX')),
          const SizedBox(height: 10),
          if (_reset) ...[
            TextField(controller: _code, keyboardType: TextInputType.number, autofillHints: const [AutofillHints.oneTimeCode], decoration: const InputDecoration(labelText: 'Klinikten aldığın kod')),
            const SizedBox(height: 10),
          ],
          TextField(controller: _password, obscureText: true, autofillHints: const [AutofillHints.password], onSubmitted: (_) => _submit(), decoration: InputDecoration(labelText: _reset ? 'Yeni şifre (en az 8 karakter)' : _register ? 'Şifre (en az 8 karakter)' : 'Şifre')),
          const SizedBox(height: 14),
          if (_register) ...[
            Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Checkbox(key: const Key('consent'), value: _consent, onChanged: (v) => setState(() => _consent = v ?? false)),
              const Expanded(
                child: Padding(
                  padding: EdgeInsets.only(top: 6),
                  child: Text('KVKK metnini okudum; sağlık bilgim dahil verilerimin randevu için işlenmesini onaylıyorum.', style: TextStyle(fontSize: 14)),
                ),
              ),
            ]),
            TextButton(onPressed: () => showPrivacy(context), child: const Text('Aydınlatma metnini oku')),
            const SizedBox(height: 6),
          ],
          if (_error != null) ErrorBox(_error!),
          FilledButton(onPressed: _busy ? null : _submit, child: Text(_reset ? 'Şifreyi yenile' : _register ? 'Hesap oluştur' : 'Giriş yap')),
          if (!_register) TextButton(onPressed: _busy ? null : _toggleReset, child: Text(_reset ? 'Girişe dön' : 'Şifremi unuttum')),
        ]),
      );
}

/// KVKK metnini alttan açılan sayfada gösterir; form olduğu gibi kalır.
Future<void> showPrivacy(BuildContext context) {
  final text = Api.privacy();
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    showDragHandle: true,
    builder: (_) => FutureBuilder(
      future: text,
      builder: (_, snapshot) {
        if (snapshot.hasError) return const Padding(padding: EdgeInsets.all(32), child: Text('Metin yüklenemedi.'));
        final data = snapshot.data;
        if (data == null) return const Padding(padding: EdgeInsets.all(48), child: Center(child: CircularProgressIndicator()));
        final (title, sections) = data;
        return ListView(padding: const EdgeInsets.fromLTRB(24, 0, 24, 32), children: [
          Text(title, style: display(26)),
          for (final (heading, body) in sections) ...[
            const SizedBox(height: 16),
            Text(heading, style: const TextStyle(fontWeight: FontWeight.w700)),
            const SizedBox(height: 4),
            Text(body),
          ],
        ]);
      },
    ),
  );
}

class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});

  @override
  Widget build(BuildContext context) => SafeArea(
        child: ValueListenableBuilder<String?>(
          valueListenable: Api.userName,
          builder: (_, name, __) => ListView(padding: const EdgeInsets.all(24), children: [
            Text(name == null ? 'Hoş geldin.' : 'Merhaba,\n$name', style: display(36)),
            const SizedBox(height: 24),
            if (name == null)
              const AuthForm()
            else ...[
              const FamilyList(),
              FilledButton(onPressed: Api.logout, child: const Text('Çıkış yap')),
            ],
          ]),
        ),
      );
}
