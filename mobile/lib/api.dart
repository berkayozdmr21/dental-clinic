import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

import 'reminders.dart';

/// Gerçek telefonda: flutter run --dart-define=API_URL=http://<bilgisayar-ip>:5080
final String apiUrl = const String.fromEnvironment('API_URL').isNotEmpty
    ? const String.fromEnvironment('API_URL')
    : (Platform.isAndroid ? 'http://10.0.2.2:5080' : 'http://localhost:5080');

class Doctor {
  Doctor.fromJson(Map<String, dynamic> j)
      : id = j['id'], name = j['name'], specialty = j['specialty'],
        color = int.parse('FF${(j['color'] as String).substring(1)}', radix: 16);
  final int id, color;
  final String name, specialty;
  String get initials => name.replaceFirst('Dt. ', '').split(' ').map((w) => w[0]).take(2).join();
}

class Service {
  Service.fromJson(Map<String, dynamic> j)
      : id = j['id'], name = j['name'], description = j['description'], minutes = j['durationMinutes'];
  final int id, minutes;
  final String name, description;
}

class DaySummary {
  DaySummary.fromJson(Map<String, dynamic> j)
      : date = j['date'], isClosed = j['isClosed'], freeCount = j['freeCount'];
  final String date;
  final bool isClosed;
  final int freeCount;
}

class Clinic {
  Clinic.fromJson(Map<String, dynamic> j)
      : name = j['name'], phone = j['phone'], address = j['address'], mapUrl = j['mapUrl'],
        hours = [
          for (final h in j['hours'] as List)
            (
              const {'Monday': 'Pazartesi', 'Tuesday': 'Salı', 'Wednesday': 'Çarşamba', 'Thursday': 'Perşembe', 'Friday': 'Cuma', 'Saturday': 'Cumartesi', 'Sunday': 'Pazar'}[h['day']]!,
              h['isClosed'] as bool ? 'Kapalı' : '${h['open']} – ${h['close']}',
            )
        ];
  final String name, phone, address, mapUrl;
  final List<(String, String)> hours;
}

class FamilyMember {
  FamilyMember.fromJson(Map<String, dynamic> j) : id = j['id'], name = j['fullName'];
  final int id;
  final String name;
}

class Waiting {
  Waiting.fromJson(Map<String, dynamic> j)
      : id = j['id'], date = j['date'], serviceId = j['serviceId'], serviceName = j['serviceName'],
        doctorId = j['doctorId'], doctorName = j['doctorName'], freeSlots = j['freeSlots'];
  final int id, serviceId, freeSlots;
  final int? doctorId;
  final String date, serviceName, doctorName;
}

class Plan {
  Plan.fromJson(Map<String, dynamic> j)
      : title = j['title'], patientName = j['patientName'],
        steps = [for (final s in j['steps'] as List) (s['title'] as String, s['doneOn'] != null)];
  final String title, patientName;
  final List<(String, bool)> steps;
}

class Appointment {
  Appointment.fromJson(Map<String, dynamic> j)
      : id = j['id'], date = j['date'], start = j['start'], end = j['end'], status = j['status'],
        doctorName = j['doctorName'], serviceName = j['serviceName'], canCancel = j['canCancel'],
        careTips = j['careTips'] ?? '', forName = j['forName'] ?? '',
        attending = j['attending'] ?? false, canAttend = j['canAttend'] ?? false;
  final int id;
  final String date, start, end, status, doctorName, serviceName, careTips, forName;
  final bool canCancel, attending, canAttend;

  bool get isOpen => (status == 'Pending' || status == 'Confirmed') && date.compareTo(todayIso()) >= 0;
  String get statusLabel => const {
        'Pending': 'Onay bekliyor',
        'Confirmed': 'Onaylandı',
        'Completed': 'Tamamlandı',
        'Cancelled': 'İptal',
        'NoShow': 'Gelmedi',
      }[status] ?? status;
}

class ApiException implements Exception {
  ApiException(this.message);
  final String message;
  @override
  String toString() => message;
}

/// Oturum, istekler ve canlı güncelleme. Ekranlar [changes] dinleyip kendini tazeler.
class Api {
  static const _storage = FlutterSecureStorage();
  static final ValueNotifier<String?> userName = ValueNotifier(null);
  static final ValueNotifier<int> changes = ValueNotifier(0);
  static String? _token;

  static Future<void> restore() async {
    try {
      _token = await _storage.read(key: 'token');
      userName.value = _token == null ? null : await _storage.read(key: 'name');
    } catch (_) {
      _token = null;
    }
  }

  static Future<void> logout() async {
    _token = null;
    userName.value = null;
    changes.value++;
    unawaited(Reminders.sync(const []));
    await _storage.deleteAll();
  }

  static Future<dynamic> _send(String method, String path, [Object? body]) async {
    final request = http.Request(method, Uri.parse('$apiUrl/api$path'));
    if (_token != null) request.headers['Authorization'] = 'Bearer $_token';
    if (body != null) {
      request.headers['Content-Type'] = 'application/json';
      request.body = jsonEncode(body);
    }
    final http.Response response;
    try {
      response = await http.Response.fromStream(await request.send().timeout(const Duration(seconds: 10)));
    } catch (_) {
      throw ApiException('Kliniğin sunucusuna ulaşılamadı.');
    }
    final data = response.body.isEmpty ? null : _tryDecode(response.body);
    if (response.statusCode < 300) return data;
    if (response.statusCode == 401 && _token != null) await logout();
    if (response.statusCode == 429) throw ApiException('Çok fazla deneme. Bir dakika sonra tekrar deneyin.');
    throw ApiException(data is Map && data['error'] != null ? data['error'] : 'İstek başarısız oldu.');
  }

  static dynamic _tryDecode(String body) {
    try {
      return jsonDecode(body);
    } on FormatException {
      return null;
    }
  }

  static Future<List<T>> _list<T>(String path, T Function(Map<String, dynamic>) parse) async =>
      [for (final item in await _send('GET', path) as List) parse(item)];

  static Future<List<Service>> services() => _list('/services', Service.fromJson);
  static Future<List<Doctor>> doctors() => _list('/doctors', Doctor.fromJson);
  static Future<List<Appointment>> mine() async {
    final list = await _list('/appointments/mine', Appointment.fromJson);
    unawaited(Reminders.sync(list));
    return list;
  }

  static Future<List<DaySummary>> days(int serviceId, int? doctorId) => _list(
      '/availability/days?serviceId=$serviceId&days=30${doctorId == null ? '' : '&doctorId=$doctorId'}', DaySummary.fromJson);

  static Future<List<String>> slots(int serviceId, int? doctorId, String date) async {
    final data = await _send('GET',
        '/availability?serviceId=$serviceId&date=$date${doctorId == null ? '' : '&doctorId=$doctorId'}');
    return [for (final slot in data['slots'] as List) slot['time'] as String];
  }

  static Future<List<Waiting>> waitlist() async {
    final list = await _list('/waitlist', Waiting.fromJson);
    unawaited(Reminders.announce(list));
    return list;
  }

  static Future<void> joinWaitlist(int serviceId, int? doctorId, String date, int? familyMemberId) =>
      _send('POST', '/waitlist', {'serviceId': serviceId, 'doctorId': doctorId, 'date': date, 'familyMemberId': familyMemberId});
  static Future<void> leaveWaitlist(int id) => _send('DELETE', '/waitlist/$id');

  static Future<List<Plan>> plans() => _list('/plans', Plan.fromJson);

  static Future<List<FamilyMember>> family() => _list('/family', FamilyMember.fromJson);
  static Future<FamilyMember> addFamily(String name) async => FamilyMember.fromJson(await _send('POST', '/family', {'fullName': name}));
  static Future<void> removeFamily(int id) => _send('DELETE', '/family/$id');

  static Future<Appointment> book(int serviceId, int? doctorId, String date, String time, String note, int? familyMemberId) async =>
      Appointment.fromJson(await _send('POST', '/appointments', {
        'serviceId': serviceId, 'doctorId': doctorId, 'date': date, 'time': time, 'note': note, 'source': 'mobile', 'familyMemberId': familyMemberId,
      }));

  static Future<void> attend(int id) => _send('POST', '/appointments/$id/attend');

  static Future<void> cancel(int id) => _send('POST', '/appointments/$id/cancel');

  static Future<List<DaySummary>> rescheduleDays(int id, bool anyDoctor) =>
      _list('/appointments/$id/days?anyDoctor=$anyDoctor', DaySummary.fromJson);

  static Future<List<String>> rescheduleSlots(int id, String date, bool anyDoctor) async {
    final data = await _send('GET', '/appointments/$id/slots?date=$date&anyDoctor=$anyDoctor');
    return [for (final slot in data['slots'] as List) slot['time'] as String];
  }

  static Future<void> reschedule(int id, String date, String time, bool anyDoctor) =>
      _send('POST', '/appointments/$id/reschedule', {'date': date, 'time': time, 'anyDoctor': anyDoctor});

  /// (başlık, [(alt başlık, metin)])
  static Future<(String, List<(String, String)>)> privacy() async {
    final data = await _send('GET', '/privacy');
    return (data['title'] as String, [for (final s in data['sections'] as List) (s['heading'] as String, s['body'] as String)]);
  }

  static Future<Clinic> clinic() async => Clinic.fromJson(await _send('GET', '/clinic'));
  static Future<String> clinicPhone() async => (await clinic()).phone;

  static Future<void> authenticate({required bool register, String? fullName, required String phone, required String password, String? code, bool consent = false}) async {
    final data = await _send('POST', code != null ? '/auth/reset' : register ? '/auth/register' : '/auth/login',
        {'fullName': fullName, 'phone': phone, 'password': password, 'code': code, 'consent': consent});
    if (data['user']['role'] != 'Patient') throw ApiException('Klinik hesabı için web panelini kullanın.');
    _token = data['token'];
    await _storage.write(key: 'token', value: _token);
    await _storage.write(key: 'name', value: data['user']['fullName']);
    userName.value = data['user']['fullName'];
    changes.value++;
  }

  /// Sunucunun "değişti" yayınını dinler; koparsa yeniden bağlanır.
  static Future<void> listen() async {
    while (true) {
      final client = http.Client();
      try {
        final response = await client.send(http.Request('GET', Uri.parse('$apiUrl/api/events')));
        changes.value++; // yeniden bağlanınca kaçanları al
        await for (final line in response.stream.transform(utf8.decoder).transform(const LineSplitter())) {
          if (line.startsWith('data:')) changes.value++;
        }
      } catch (_) {
        // sunucu kapalı; birazdan tekrar denenecek
      } finally {
        client.close();
      }
      await Future<void>.delayed(const Duration(seconds: 4));
    }
  }
}

const _months = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const _days = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const shortDays = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

/// Klinik saati (Türkiye, UTC+3) ile bugün.
String todayIso() => DateTime.now().toUtc().add(const Duration(hours: 3)).toIso8601String().substring(0, 10);

String longDate(String iso) {
  final d = DateTime.parse(iso);
  return '${d.day} ${_months[d.month - 1]} ${_days[d.weekday - 1]}';
}

/// "Bugün" / "Yarın" ya da null.
String? soonLabel(String iso) {
  final days = DateTime.parse(iso).difference(DateTime.parse(todayIso())).inDays;
  return switch (days) { 0 => 'Bugün', 1 => 'Yarın', _ => null };
}

String shortMonth(String iso) => _months[DateTime.parse(iso).month - 1].substring(0, 3);
