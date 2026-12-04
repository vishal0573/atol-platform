import 'dart:async';

import 'package:atol_mobile/core/config/app_config_cache.dart';
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/features/notifications/application/push_coordinator.dart';
import 'package:atol_mobile/features/notifications/data/notifications_repository.dart';
import 'package:atol_mobile/features/notifications/domain/push_service.dart';
import 'package:atol_mobile/features/profile/data/me_repository.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import 'helpers/fake_api.dart';

class _FakePush implements PushService {
  final openedCtl = StreamController<PushMessage>.broadcast();
  final tokenCtl = StreamController<String>.broadcast();
  PushMessage? initial;

  @override
  bool get isSupported => true;
  @override
  Future<PushPermission> permission() async => PushPermission.granted;
  @override
  Future<PushPermission> requestPermission() async => PushPermission.granted;
  @override
  Future<String?> token() async => 'tok0';
  @override
  Stream<String> get tokenRefreshed => tokenCtl.stream;
  @override
  Stream<PushMessage> get opened => openedCtl.stream;
  @override
  Future<PushMessage?> initialMessage() async => initial;
}

class _Rig {
  _Rig({
    this.signedIn = true,
    Flavor flavor = Flavor.partner,
    PushMessage? launchedBy,
  }) {
    push.initial = launchedBy;
    coordinator = PushCoordinator(
      push: push,
      flavor: flavor,
      open: paths.add,
      reportSeen: (id) async {
        if (seenFails) throw Exception('offline');
        seen.add(id);
      },
      registerToken: (t) async => tokens.add(t),
      isSignedIn: () => signedIn,
    )..start();
  }

  final push = _FakePush();
  final paths = <String>[];
  final seen = <String>[];
  final tokens = <String>[];
  bool signedIn;
  bool seenFails = false;
  late final PushCoordinator coordinator;
}

const _tap = {
  'messageId': 'msg-1',
  'type': 'requirement',
  'kind': 'placement',
  'id': 'req-1',
};

Future<void> _settle() => Future<void>.delayed(Duration.zero);

void main() {
  group('PushCoordinator: token registration', () {
    test('a refreshed token is registered while signed in', () async {
      final r = _Rig();
      r.push.tokenCtl.add('tok1');
      await _settle();
      expect(r.tokens, ['tok1']);
    });

    test(
      'a token while signed out is left to the sign-in registration',
      () async {
        final r = _Rig(signedIn: false);
        r.push.tokenCtl.add('tok1');
        await _settle();
        expect(r.tokens, isEmpty);
      },
    );
  });

  group('PushCoordinator: tap handling', () {
    test('a tap opens the requirement and reports the push as seen', () async {
      final r = _Rig();
      r.push.openedCtl.add(const PushMessage(_tap));
      await _settle();
      expect(r.paths, ['/requirements/placement/req-1']);
      expect(r.seen, ['msg-1']);
    });

    test(
      'the launching push (terminated app) is handled the same way',
      () async {
        final r = _Rig(launchedBy: const PushMessage(_tap));
        await _settle();
        expect(r.paths, ['/requirements/placement/req-1']);
        expect(r.seen, ['msg-1']);
      },
    );

    test('a push tapped while signed out is reported after sign-in', () async {
      final r = _Rig(signedIn: false);
      r.push.openedCtl.add(const PushMessage(_tap));
      await _settle();
      expect(r.paths, hasLength(1)); // the router sends to login, then on
      expect(r.seen, isEmpty);
      r.signedIn = true;
      await r.coordinator.flushSeen();
      expect(r.seen, ['msg-1']);
    });

    test('a failed report is kept and retried, then sent once', () async {
      final r = _Rig()..seenFails = true;
      r.push.openedCtl.add(const PushMessage(_tap));
      await _settle();
      expect(r.seen, isEmpty);
      r.seenFails = false;
      await r.coordinator.flushSeen();
      await r.coordinator.flushSeen();
      expect(r.seen, ['msg-1']);
    });

    test('a push without a usable id or target never crashes', () async {
      final r = _Rig();
      r.push.openedCtl
        ..add(const PushMessage({'messageId': '../x', 'type': 'nope'}))
        ..add(const PushMessage({}));
      await _settle();
      expect(r.paths, isEmpty);
      expect(r.seen, isEmpty);
    });
  });

  group('API calls', () {
    test('markPushSeen posts to /messages/:id/seen', () async {
      final adapter = FakeAdapter((_) => ResponseBody.fromString('', 204));
      final dio = Dio()..httpClientAdapter = adapter;
      final repo = NotificationsRepository(
        dio: dio,
        cache: _MockCache(),
        submitter: _MockSubmitter(),
      );
      await repo.markPushSeen('msg-1');
      expect(adapter.requests.single.method, 'POST');
      expect(adapter.requests.single.path, '/messages/msg-1/seen');
    });

    test('registerCurrentDevice sends the FCM token', () async {
      final adapter = FakeAdapter((_) => ResponseBody.fromString('', 204));
      final dio = Dio()..httpClientAdapter = adapter;
      final repo = MeRepository(dio: dio, cache: _MockMeCache());
      await repo.registerCurrentDevice(appVersion: '1.0.0', fcmToken: 'tok1');
      expect(adapter.requests.single.method, 'PUT');
      expect(adapter.requests.single.path, '/me/devices/current');
      expect(adapter.requests.single.data, {
        'appVersion': '1.0.0',
        'fcmToken': 'tok1',
      });
    });
  });
}

class _MockCache extends Mock implements JsonCacheStore {}

class _MockSubmitter extends Mock implements OutboxSubmitter {}

class _MockMeCache extends Mock implements AppConfigCache {}
