import 'dart:io';

import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/db/outbox_repository.dart';
import 'package:atol_mobile/features/profile/application/language_sync.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_api.dart';

void main() {
  late Directory dir;
  late AppDatabase db;
  late OutboxRepository outbox;
  var offline = false;
  late FakeAdapter adapter;
  late Dio dio;

  setUp(() {
    dir = Directory.systemTemp.createTempSync('atol_lang_');
    db = AppDatabase.file(File('${dir.path}/test.sqlite'));
    outbox = OutboxRepository(db);
    offline = false;
    adapter = FakeAdapter((o) {
      if (offline) {
        throw DioException.connectionError(requestOptions: o, reason: 'off');
      }
      return jsonResponse(200, {'language': 'hi'});
    });
    dio = Dio(BaseOptions(baseUrl: 'http://api.test'))
      ..httpClientAdapter = adapter;
  });

  tearDown(() async {
    await db.close();
    if (dir.existsSync()) dir.deleteSync(recursive: true);
  });

  LanguageSync sync({bool signedIn = true}) => LanguageSync(
    outbox: outbox,
    dio: dio,
    isSignedIn: () async => signedIn,
  );

  test('signed in: sends PATCH /me with an idempotency key', () async {
    await sync().push('hi');
    expect(adapter.requests, hasLength(1));
    final r = adapter.requests.single;
    expect(r.method, 'PATCH');
    expect(r.path, '/me');
    expect(r.data, {'language': 'hi'});
    expect(r.headers['Idempotency-Key'], isNotNull);
    expect(await outbox.pending(), isEmpty);
  });

  test('offline: stays queued and goes out when the network returns', () async {
    offline = true;
    await sync().push('hi');
    expect(await outbox.pending(), hasLength(1));
    offline = false;
    await outbox.flush(dio);
    expect(await outbox.pending(), isEmpty);
    expect(adapter.requests.last.data, {'language': 'hi'});
  });

  test('signed out: nothing is queued or sent', () async {
    await sync(signedIn: false).push('hi');
    expect(adapter.requests, isEmpty);
    expect(await outbox.pending(), isEmpty);
  });
}
