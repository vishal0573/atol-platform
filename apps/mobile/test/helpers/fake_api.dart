import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';

typedef ApiHandler = FutureOr<ResponseBody> Function(RequestOptions o);

/// Dio adapter that records requests and answers from a handler.
class FakeAdapter implements HttpClientAdapter {
  FakeAdapter(this.handler);

  final ApiHandler handler;
  final requests = <RequestOptions>[];

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    requests.add(options);
    return await handler(options);
  }

  @override
  void close({bool force = false}) {}
}

ResponseBody jsonResponse(
  int status,
  Object? body, {
  Map<String, List<String>> headers = const {},
}) => ResponseBody.fromString(
  body == null ? '' : jsonEncode(body),
  status,
  headers: {
    Headers.contentTypeHeader: ['application/json'],
    ...headers,
  },
);

/// `GET /me` payload shaped like `MeService.get`.
Map<String, dynamic> meJson({
  String type = 'STAFF',
  Map<String, String> min = const {
    'partner': '0.0.0',
    'team': '0.0.0',
    'management': '0.0.0',
  },
}) => {
  'id': 'u1',
  'type': type,
  'name': 'Ramesh Kumar',
  'email': type == 'STAFF' ? 'ramesh@atol.example' : null,
  'mobile': '9876543210',
  'language': 'en',
  'roles': [
    {'code': 'BM', 'name': 'Branch Manager', 'dataScope': 'BRANCH'},
  ],
  'employee': type == 'STAFF'
      ? {
          'id': 'e1',
          'code': 'ATOL-0042',
          'designation': 'Branch Manager',
          'homeBranchId': 'b1',
        }
      : null,
  'vendor': type == 'VENDOR' ? {'id': 'v1', 'firm': 'Kumar Roadlines'} : null,
  'homeBranch': type == 'STAFF'
      ? {'id': 'b1', 'code': 'MUM', 'name': 'Mumbai Branch'}
      : null,
  'manager': type == 'STAFF'
      ? {'id': 'm1', 'name': 'Sunita Rao', 'designation': 'Regional Manager'}
      : null,
  'backup': type == 'STAFF' ? {'id': 'b2', 'name': 'Anil Mehta'} : null,
  'currentDelegation': type == 'STAFF'
      ? {
          'id': 'dl1',
          'role': 'DELEGATOR',
          'counterpart': {'id': 'x', 'name': 'Anil Mehta'},
          'fromAt': '2026-12-01T00:00:00.000Z',
          'toAt': '2026-12-10T00:00:00.000Z',
          'reason': 'Leave',
        }
      : null,
  'minAppVersion': {...min, 'desktop': '0.0.0'},
};
