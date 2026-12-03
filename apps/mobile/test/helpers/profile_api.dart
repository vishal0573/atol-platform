import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/network/dio_client.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/misc.dart' show Override;

import 'fake_api.dart';

/// API double for the profile and device endpoints.
class ProfileApi {
  ProfileApi({this.type = 'STAFF', this.meStatus = 200, String min = '0.0.0'})
    : min = {'partner': min, 'team': min, 'management': min};

  final String type;
  int meStatus;
  Map<String, String> min;
  final deleted = <String>[];
  List<Map<String, dynamic>> devices = <Map<String, dynamic>>[
    {
      'id': 'd1',
      'platform': 'ANDROID',
      'appFlavor': 'team',
      'appVersion': '0.1.0',
      'name': 'Samsung SM-A515F',
      'lastSeenAt': '2026-12-03T05:30:00.000Z',
      'current': true,
    },
    {
      'id': 'd2',
      'platform': 'ANDROID',
      'appFlavor': 'team',
      'appVersion': '0.0.9',
      'name': 'Redmi 9A',
      'lastSeenAt': '2026-11-30T10:00:00.000Z',
      'current': false,
    },
  ];

  late final adapter = FakeAdapter((o) {
    final path = o.path;
    if (path == '/me') {
      if (meStatus == 0) {
        throw DioException.connectionError(requestOptions: o, reason: 'off');
      }
      if (meStatus != 200) {
        return jsonResponse(
          meStatus,
          {'code': 'APP_UPGRADE_REQUIRED'},
          headers: {
            'x-min-app-version': ['9.0.0'],
          },
        );
      }
      return jsonResponse(200, meJson(type: type, min: min));
    }
    if (path == '/employees/e1') {
      return jsonResponse(200, {
        'manager': {'id': 'm1', 'name': 'Sunita Rao'},
        'backup': {'id': 'b1', 'name': 'Anil Mehta'},
      });
    }
    if (path == '/employees/e1/delegations') {
      return jsonResponse(200, [
        {
          'inForce': true,
          'fromAt': '2026-12-01T00:00:00.000Z',
          'toAt': '2026-12-10T00:00:00.000Z',
          'delegate': {'id': 'x', 'name': 'Anil Mehta'},
        },
      ]);
    }
    if (path == '/me/devices' && o.method == 'GET') {
      return jsonResponse(200, {'data': devices});
    }
    if (path.startsWith('/me/devices/') && o.method == 'DELETE') {
      final id = path.split('/').last;
      deleted.add(id);
      devices = devices.where((d) => d['id'] != id).toList();
      return jsonResponse(204, null);
    }
    return jsonResponse(404, {'code': 'NOT_FOUND'});
  });
}

List<Override> profileOverrides(ProfileApi api, {String version = '0.1.0'}) {
  final store = MemoryTokenStore()
    ..access = 'a'
    ..refresh = 'r'
    ..name = 'Ramesh Kumar';
  return [
    tokenStoreProvider.overrideWithValue(store),
    appVersionProvider.overrideWithValue(version),
    dioProvider.overrideWith(
      (ref) => createApiDio(
        baseUrl: 'http://api.test',
        flavorKey: 'team',
        appVersion: version,
        tokenStore: store,
        languageCode: () => 'en',
        onSessionExpired: () {},
        onUpgradeRequired: (min) =>
            ref.read(upgradeRequiredProvider.notifier).mark(min),
        adapter: api.adapter,
      ),
    ),
    offlineProvider.overrideWith((ref) => Stream.value(false)),
  ];
}
