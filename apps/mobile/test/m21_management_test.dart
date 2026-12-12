// US-M21-08 approvals, US-M21-09 users, US-M21-16 biometric unlock and the
// staff "Forgot password" flow. Repositories are the real ones over the fake
// HTTP adapter, so a screen test also checks the request it sends.
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/launch/contact_launcher.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/approvals/data/approvals_providers.dart';
import 'package:atol_mobile/features/approvals/data/approvals_repository.dart';
import 'package:atol_mobile/features/approvals/domain/approval_models.dart';
import 'package:atol_mobile/features/approvals/presentation/approval_detail_screen.dart';
import 'package:atol_mobile/features/approvals/presentation/approvals_screen.dart';
import 'package:atol_mobile/features/auth/application/biometric_controller.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/auth/data/biometric_store.dart';
import 'package:atol_mobile/features/auth/data/password_reset_repository.dart';
import 'package:atol_mobile/features/auth/domain/auth_repository.dart';
import 'package:atol_mobile/features/auth/domain/biometric_authenticator.dart';
import 'package:atol_mobile/features/auth/domain/password_policy.dart';
import 'package:atol_mobile/features/auth/presentation/biometric_gate.dart';
import 'package:atol_mobile/features/auth/presentation/change_password_screen.dart';
import 'package:atol_mobile/features/auth/presentation/forgot_password_screen.dart';
import 'package:atol_mobile/features/auth/presentation/reset_password_screen.dart';
import 'package:atol_mobile/features/auth/presentation/staff_login_screen.dart';
import 'package:atol_mobile/features/profile/application/me_providers.dart';
import 'package:atol_mobile/features/profile/domain/models.dart';
import 'package:atol_mobile/features/tasks/data/tasks_providers.dart';
import 'package:atol_mobile/features/tasks/data/tasks_repository.dart';
import 'package:atol_mobile/features/tasks/domain/task_models.dart';
import 'package:atol_mobile/features/tasks/presentation/reassign_dialog.dart';
import 'package:atol_mobile/features/users/data/users_providers.dart';
import 'package:atol_mobile/features/users/data/users_repository.dart';
import 'package:atol_mobile/features/users/domain/user_models.dart';
import 'package:atol_mobile/features/users/presentation/user_detail_screen.dart';
import 'package:atol_mobile/features/users/presentation/users_screen.dart';
import 'package:dio/dio.dart';
import 'package:drift/drift.dart' show driftRuntimeOptions;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fakes.dart';
import 'helpers/a11y_checks.dart';
import 'helpers/fake_api.dart';
import 'helpers/pump_app.dart';
import 'helpers/s5_fixtures.dart';

typedef _R = ResponseBody Function(RequestOptions);

_R _ok(Object? body, [int status = 200]) =>
    (o) => jsonResponse(status, body);

Map<String, dynamic> _page(List<Object> data) => {
  'data': data,
  'meta': {'page': 1, 'totalPages': 1},
};

Map<String, dynamic> _approval({
  String type = 'BLACKLIST',
  String id = 'e1',
  String title = 'MH12 AB 1234',
  String? by = 'Anil Mehta',
}) => {
  'key': '$type:$id',
  'type': type,
  'entityId': id,
  'title': title,
  'subtype': type == 'VENDOR_ONBOARD' ? 'BROKER' : 'BLACKLIST',
  'requestedByName': by,
  'requestedAt': '2026-12-01T05:00:00.000Z',
  'note': 'Misconduct on trip',
  'approvePath': type == 'VENDOR_ONBOARD'
      ? '/vendors/$id/approve'
      : '/blacklist/$id/approve',
  'rejectPath': type == 'VENDOR_ONBOARD'
      ? '/vendors/$id/reject'
      : '/blacklist/$id/reject',
  'reasonRequiredOnReject': true,
};

Future<void> _settle(WidgetTester t) async {
  await t.pump(const Duration(milliseconds: 600));
  await t.pump(const Duration(milliseconds: 600));
}

Future<S5Env> _open(
  WidgetTester t,
  Widget screen,
  Map<String, _R> routes, {
  Flavor flavor = Flavor.management,
  String language = 'en',
  List<Override> extra = const [],
  S5Env? env,
}) async {
  t.view
    ..physicalSize = const Size(720, 2400)
    ..devicePixelRatio = 2;
  addTearDown(t.view.reset);
  final e = env ?? S5Env(routed(routes), flavor: flavor.name);
  await pumpApp(
    t,
    screen,
    flavor: flavor,
    language: language,
    overrides: <Override>[
      tokenStoreProvider.overrideWithValue(MemoryTokenStore()..refresh = 'r'),
      offlineProvider.overrideWith((ref) => Stream.value(false)),
      unsentEntriesProvider.overrideWith(
        (ref) => Stream.value(const <OutboxEntry>[]),
      ),
      approvalsRepositoryProvider.overrideWithValue(
        ApprovalsRepository(dio: e.dio, cache: e.cache),
      ),
      usersRepositoryProvider.overrideWithValue(UsersRepository(dio: e.dio)),
      passwordResetRepositoryProvider.overrideWithValue(
        PasswordResetRepository(dio: e.dio),
      ),
      tasksRepositoryProvider.overrideWithValue(
        TasksRepository(dio: e.dio, cache: e.cache, submitter: e.submitter),
      ),
      ...extra,
    ],
  );
  await _settle(t);
  return e;
}

MeProfile _me({bool admin = false}) => MeProfile(
  id: 'u1',
  type: 'STAFF',
  name: 'Ramesh',
  language: 'en',
  roleCodes: [if (admin) 'ADMIN' else 'BRANCH_MANAGER'],
);

Map<String, dynamic> _user({
  String id = 'u2',
  String type = 'STAFF',
  bool active = true,
  String name = 'Sunita Rao',
}) => {
  'id': id,
  'name': name,
  'type': type,
  'active': active,
  'status': active ? 'ACTIVE' : 'DISABLED',
  'email': 'sunita@atol.example',
  'mobile': '9876543210',
  'roles': [
    {'code': 'OPS_EXEC', 'name': 'Operations Executive'},
  ],
};

class _FakeBio implements BiometricAuthenticator {
  bool available = true;
  String sig = 'fingerprint';
  List<bool> results = [];

  @override
  Future<bool> isAvailable() async => available;

  @override
  Future<String> signature() async => sig;

  @override
  Future<bool> authenticate(String reason) async =>
      results.isNotEmpty && results.removeAt(0);
}

const _resetArgs = ResetArgs(
  identifier: 'exec@atol.local',
  challenge: OtpChallenge(
    challengeId: 'c1',
    resendAfterSec: 30,
    expiresInSec: 300,
  ),
);

void main() {
  driftRuntimeOptions.dontWarnAboutMultipleDatabases = true;
  setUpAll(loadAppFonts);

  group('approvals queue (M-APR-01)', () {
    testWidgets('lists pending items with type, who asked and age', (t) async {
      await _open(t, const ApprovalsScreen(), {
        'GET /approvals/pending': _ok(
          _page([
            _approval(),
            _approval(
              type: 'VENDOR_ONBOARD',
              id: 'v1',
              title: 'Kumar Roadlines',
            ),
          ]),
        ),
      });
      expect(find.text('2 waiting for your decision'), findsOneWidget);
      expect(find.text('MH12 AB 1234'), findsOneWidget);
      expect(find.text('Kumar Roadlines'), findsOneWidget);
      expect(find.text('Blacklist'), findsOneWidget);
      expect(find.text('New vendor'), findsOneWidget);
      expect(find.textContaining('Asked by Anil Mehta'), findsWidgets);
      expectTouchTargets(t);
    });

    testWidgets('Hindi labels', (t) async {
      await _open(t, const ApprovalsScreen(), {
        'GET /approvals/pending': _ok(_page([_approval()])),
      }, language: 'hi');
      expect(find.text('ब्लैकलिस्ट'), findsOneWidget);
      expect(find.text('1 पर आपके फैसले का इंतज़ार है'), findsOneWidget);
    });

    testWidgets('says so when the server sent only the newest of each kind', (
      t,
    ) async {
      await _open(t, const ApprovalsScreen(), {
        'GET /approvals/pending': _ok({
          ..._page([_approval()]),
          'meta': {'totalPages': 1, 'truncated': true, 'limit': 100},
        }),
      });
      expect(find.byKey(const Key('approvals-capped')), findsOneWidget);
      expect(find.textContaining('newest 100'), findsOneWidget);
    });

    testWidgets('no capped notice for a complete list', (t) async {
      await _open(t, const ApprovalsScreen(), {
        'GET /approvals/pending': _ok({
          ..._page([_approval()]),
          'meta': {'totalPages': 1, 'truncated': false, 'limit': 100},
        }),
      });
      expect(find.byKey(const Key('approvals-capped')), findsNothing);
    });

    testWidgets('empty state', (t) async {
      await _open(t, const ApprovalsScreen(), {
        'GET /approvals/pending': _ok(_page([])),
      });
      expect(find.text('Nothing is waiting for you'), findsOneWidget);
    });

    testWidgets('permission denied shows the forbidden view', (t) async {
      await _open(t, const ApprovalsScreen(), {
        'GET /approvals/pending': (o) =>
            jsonResponse(403, problem('FORBIDDEN', 403)),
      });
      expect(find.text('MH12 AB 1234'), findsNothing);
      expect(find.byIcon(Icons.lock_outline), findsWidgets);
    });

    testWidgets('server error offers retry', (t) async {
      await _open(t, const ApprovalsScreen(), {
        'GET /approvals/pending': (o) =>
            jsonResponse(500, problem('INTERNAL', 500)),
      });
      expect(find.text('Try again'), findsOneWidget);
    });

    testWidgets('offline with a saved copy shows it with last updated', (
      t,
    ) async {
      final e = S5Env(
        routed({'GET /approvals/pending': (o) => throw offline(o)}),
      );
      await e.cache.put('approvals:pending', {
        'data': [_approval()],
      });
      await _open(t, const ApprovalsScreen(), const {}, env: e);
      expect(find.text('MH12 AB 1234'), findsOneWidget);
      expect(find.textContaining('Last updated'), findsOneWidget);
    });

    test('unknown types from a newer API are skipped', () {
      expect(PendingApproval.tryParse(_approval(type: 'REOPEN')), isNull);
      expect(PendingApproval.tryParse(_approval()), isNotNull);
    });
  });

  group('approval detail (M-APR-02/03)', () {
    PendingApproval item() => PendingApproval.tryParse(_approval())!;

    testWidgets('approve asks to confirm, then sends the decision', (t) async {
      final e = await _open(t, ApprovalDetailScreen(approval: item()), {
        'POST /blacklist/e1/approve': _ok({'id': 'e1'}),
      });
      await t.tap(find.text('Approve'));
      await t.pump();
      await t.pump();
      expect(find.text('Approve this?'), findsOneWidget);
      expect(find.text('Blacklist: MH12 AB 1234'), findsOneWidget);
      expect(
        e.adapter.requests.where((r) => r.method == 'POST'),
        isEmpty,
        reason: 'nothing is sent before the confirmation',
      );
      await t.tap(find.text('Yes, approve'));
      await _settle(t);
      final post = e.adapter.requests.singleWhere((r) => r.method == 'POST');
      expect(post.path, '/blacklist/e1/approve');
    });

    testWidgets('reject needs a reason of 5 letters and sends it as note', (
      t,
    ) async {
      final e = await _open(t, ApprovalDetailScreen(approval: item()), {
        'POST /blacklist/e1/reject': _ok({'id': 'e1'}),
      });
      await t.tap(find.text('Reject'));
      await t.pump();
      await t.pump();
      await t.tap(find.widgetWithText(FilledButton, 'Reject'));
      await t.pump();
      expect(
        find.text('Write the reason (at least 5 letters)'),
        findsOneWidget,
      );
      expect(e.adapter.requests.where((r) => r.method == 'POST'), isEmpty);
      await t.enterText(
        find.byKey(const Key('rejectReason')),
        'Not enough proof',
      );
      await t.tap(find.widgetWithText(FilledButton, 'Reject'));
      await _settle(t);
      final post = e.adapter.requests.singleWhere((r) => r.method == 'POST');
      expect(post.path, '/blacklist/e1/reject');
      expect(post.data, {'note': 'Not enough proof'});
    });

    testWidgets('offline: says nothing was sent and queues nothing', (t) async {
      await _open(t, ApprovalDetailScreen(approval: item()), {
        'POST /blacklist/e1/approve': (o) => throw offline(o),
      });
      await t.tap(find.text('Approve'));
      await t.pump();
      await t.pump();
      await t.tap(find.text('Yes, approve'));
      await _settle(t);
      expect(
        find.text(
          'No internet. Nothing was sent. Try again when you are online.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('someone else decided first: the refusal is shown', (t) async {
      await _open(t, ApprovalDetailScreen(approval: item()), {
        'POST /blacklist/e1/approve': (o) =>
            jsonResponse(422, problem('INVALID_STATE_TRANSITION', 422)),
        'GET /approvals/pending': _ok(_page([])),
      });
      await t.tap(find.text('Approve'));
      await t.pump();
      await t.pump();
      await t.tap(find.text('Yes, approve'));
      await _settle(t);
      expect(find.byIcon(Icons.error_outline), findsOneWidget);
    });
  });

  group('users (US-M21-09)', () {
    testWidgets('non-administrators are refused', (t) async {
      await _open(
        t,
        const UsersScreen(),
        {
          'GET /users': _ok(_page([_user()])),
        },
        extra: [meProvider.overrideWith((ref) async => _me())],
      );
      expect(find.text('Sunita Rao'), findsNothing);
      expect(find.byIcon(Icons.lock_outline), findsWidgets);
    });

    testWidgets('administrator lists and searches users', (t) async {
      final e = await _open(
        t,
        const UsersScreen(),
        {
          'GET /users': _ok(
            _page([
              _user(),
              _user(
                id: 'u3',
                type: 'VENDOR',
                name: 'Kumar Roadlines',
                active: false,
              ),
            ]),
          ),
        },
        extra: [meProvider.overrideWith((ref) async => _me(admin: true))],
      );
      expect(find.text('Sunita Rao'), findsOneWidget);
      expect(find.text('Kumar Roadlines'), findsOneWidget);
      expect(find.text('Active'), findsOneWidget);
      expect(find.text('Deactivated'), findsOneWidget);
      await t.enterText(find.byKey(const Key('userSearch')), 'sunita');
      await t.pump(const Duration(milliseconds: 500));
      await _settle(t);
      expect(
        e.adapter.requests.any((r) => r.queryParameters['q'] == 'sunita'),
        isTrue,
      );
    });

    testWidgets('deactivate needs a reason and posts it', (t) async {
      final e = await _open(
        t,
        UserDetailScreen(user: ManagedUser.fromJson(_user())),
        {
          'GET /users/u2/devices': _ok(_page([])),
          'POST /users/u2/deactivate': _ok({'id': 'u2', 'status': 'DISABLED'}),
        },
      );
      await t.tap(find.text('Deactivate'));
      await t.pump();
      await t.pump();
      await t.tap(find.widgetWithText(FilledButton, 'Deactivate'));
      await t.pump();
      expect(
        find.text('Write the reason (at least 5 letters)'),
        findsOneWidget,
      );
      await t.enterText(
        find.byKey(const Key('deactivateReason')),
        'Left the company',
      );
      await t.tap(find.widgetWithText(FilledButton, 'Deactivate'));
      await _settle(t);
      final post = e.adapter.requests.singleWhere(
        (r) => r.method == 'POST' && r.path.endsWith('/deactivate'),
      );
      expect(post.data, {'reason': 'Left the company'});
      expect(find.text('Activate'), findsOneWidget);
    });

    testWidgets('last administrator: the server refusal is explained', (
      t,
    ) async {
      await _open(t, UserDetailScreen(user: ManagedUser.fromJson(_user())), {
        'GET /users/u2/devices': _ok(_page([])),
        'POST /users/u2/deactivate': (o) => jsonResponse(422, {
          ...problem('INVALID_STATE_TRANSITION', 422),
          'params': {'reason': 'LAST_ADMIN'},
        }),
      });
      await t.tap(find.text('Deactivate'));
      await t.pump();
      await t.pump();
      await t.enterText(
        find.byKey(const Key('deactivateReason')),
        'Left the company',
      );
      await t.tap(find.widgetWithText(FilledButton, 'Deactivate'));
      await _settle(t);
      expect(
        find.text(
          'This is the last active administrator. '
          'Make another administrator first.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('log out a lost device revokes that device', (t) async {
      final e = await _open(
        t,
        UserDetailScreen(user: ManagedUser.fromJson(_user())),
        {
          'GET /users/u2/devices': _ok(
            _page([
              {
                'id': 'd1',
                'platform': 'ANDROID',
                'name': 'Sunita phone',
                'lastSeenAt': '2026-12-03T05:00:00.000Z',
              },
            ]),
          ),
          'DELETE /users/u2/devices/d1': (o) => jsonResponse(204, null),
        },
      );
      expect(find.text('Sunita phone'), findsOneWidget);
      await t.ensureVisible(find.text('Log out this phone'));
      await t.tap(find.text('Log out this phone'));
      await t.pump();
      await t.pump();
      await t.tap(find.widgetWithText(FilledButton, 'Log out this phone'));
      await _settle(t);
      expect(
        e.adapter.requests.any(
          (r) => r.method == 'DELETE' && r.path == '/users/u2/devices/d1',
        ),
        isTrue,
      );
    });

    testWidgets('partner: reset device signs the partner out everywhere', (
      t,
    ) async {
      final e = await _open(
        t,
        UserDetailScreen(
          user: ManagedUser.fromJson(
            _user(id: 'u3', type: 'VENDOR', name: 'Kumar Roadlines'),
          ),
        ),
        {
          'GET /users/u3/devices': _ok(_page([])),
          'POST /users/u3/sessions/revoke': _ok({'revokedDevices': 1}),
        },
      );
      expect(find.text('Reset access'), findsNothing);
      await t.tap(find.text('Reset device'));
      await t.pump();
      await t.pump();
      await t.tap(find.widgetWithText(FilledButton, 'Reset device'));
      await _settle(t);
      expect(
        e.adapter.requests.any((r) => r.path == '/users/u3/sessions/revoke'),
        isTrue,
      );
    });

    test('ManagedUser parses roles and status', () {
      final u = ManagedUser.fromJson(_user(active: false));
      expect(u.active, isFalse);
      expect(u.roles, ['Operations Executive']);
      expect(u.isPartner, isFalse);
    });
  });

  group('escalated task: reassign and call', () {
    AtolTask task() => AtolTask.fromJson(const {
      'id': 't1',
      'type': 'BRANCH_ACK',
      'status': 'OPEN',
      'assignee': {'id': 'e9', 'name': 'Anil Mehta', 'mobile': '9811100001'},
      'actions': {'reassign': true, 'acknowledge': true},
    });

    test('model reads the owner phone and the reassign action', () {
      expect(task().assigneeMobile, '9811100001');
      expect(task().canReassign, isTrue);
      expect(telUri(task().assigneeMobile).toString(), 'tel:+919811100001');
    });

    testWidgets('pick a person, give a reason, post to the reassign path', (
      t,
    ) async {
      final e = await _open(
        t,
        Consumer(
          builder: (context, ref, _) => Scaffold(
            body: Center(
              child: FilledButton(
                onPressed: () async {
                  final c = await showDialog<ReassignChoice>(
                    context: context,
                    builder: (_) => const ReassignDialog(),
                  );
                  if (c != null) {
                    await ref
                        .read(tasksRepositoryProvider)
                        .reassign('t1', c.person.id, c.reason);
                  }
                },
                child: const Text('open'),
              ),
            ),
          ),
        ),
        {
          'GET /employees': _ok(
            _page([
              {
                'id': 'e5',
                'name': 'Sunita Rao',
                'designation': {'name': 'Branch Manager'},
              },
            ]),
          ),
          'POST /tasks/t1/reassign': _ok({'id': 't1'}),
        },
      );
      await t.tap(find.text('open'));
      await _settle(t);
      expect(find.text('Sunita Rao'), findsOneWidget);
      await t.tap(find.text('Give task'));
      await t.pump();
      expect(find.text('Choose a person'), findsOneWidget);
      await t.tap(find.byKey(const Key('person-e5')));
      await t.pump();
      await t.tap(find.text('Give task'));
      await t.pump();
      expect(
        find.text('Write the reason (at least 5 letters)'),
        findsOneWidget,
      );
      await t.enterText(
        find.byKey(const Key('reassignReason')),
        'Out of office',
      );
      await t.tap(find.text('Give task'));
      await _settle(t);
      final post = e.adapter.requests.singleWhere((r) => r.method == 'POST');
      expect(post.path, '/tasks/t1/reassign');
      expect(post.data, {'assigneeId': 'e5', 'reason': 'Out of office'});
    });
  });

  group('forgot password (D-86)', () {
    test('password policy mirrors the server', () {
      expect(checkPassword('Short1a'), PasswordProblem.tooShort);
      expect(checkPassword('alllowercase1'), PasswordProblem.missingKinds);
      expect(checkPassword('NoDigitsHereAtAll'), PasswordProblem.missingKinds);
      expect(checkPassword('ValidPass123'), isNull);
    });

    testWidgets('login screen links to it', (t) async {
      await _open(t, const StaffLoginScreen(), const {});
      expect(find.byKey(const Key('forgotPasswordLink')), findsOneWidget);
      expect(find.text('Forgot password?'), findsOneWidget);
    });

    testWidgets('asks for the identifier and posts it', (t) async {
      final router = GoRouter(
        routes: [
          GoRoute(path: '/', builder: (_, _) => const SizedBox()),
          GoRoute(
            path: Routes.resetPassword,
            builder: (_, _) => const SizedBox(),
          ),
        ],
      );
      addTearDown(router.dispose);
      final e = await _open(
        t,
        InheritedGoRouter(
          goRouter: router,
          child: const ForgotPasswordScreen(),
        ),
        {
          'POST /auth/password/forgot': _ok({
            'challengeId': 'c1',
            'resendAfterSec': 30,
            'expiresInSec': 300,
          }),
        },
      );
      await t.tap(find.text('Send OTP'));
      await t.pump();
      expect(find.text('Enter your email or mobile number'), findsOneWidget);
      await t.enterText(
        find.byKey(const Key('forgotIdentifier')),
        ' exec@atol.local ',
      );
      await t.tap(find.text('Send OTP'));
      await _settle(t);
      final post = e.adapter.requests.singleWhere((r) => r.method == 'POST');
      expect(post.path, '/auth/password/forgot');
      expect(post.data, {'identifier': 'exec@atol.local'});
    });

    testWidgets('reset validates the password, then posts OTP and password', (
      t,
    ) async {
      final router = GoRouter(
        routes: [
          GoRoute(path: '/', builder: (_, _) => const SizedBox()),
          GoRoute(path: Routes.login, builder: (_, _) => const SizedBox()),
        ],
      );
      addTearDown(router.dispose);
      final e = await _open(
        t,
        InheritedGoRouter(
          goRouter: router,
          child: const ResetPasswordScreen(args: _resetArgs),
        ),
        {'POST /auth/password/reset': (o) => jsonResponse(204, null)},
      );
      await t.enterText(find.byKey(const Key('resetOtpField')), '123456');
      await t.enterText(find.byKey(const Key('newPasswordField')), 'short');
      await t.enterText(find.byKey(const Key('confirmPasswordField')), 'short');
      await t.ensureVisible(find.text('Save password'));
      await t.tap(find.text('Save password'));
      await t.pump();
      expect(find.text('Use at least 10 characters'), findsOneWidget);
      expect(e.adapter.requests.where((r) => r.method == 'POST'), isEmpty);

      await t.enterText(
        find.byKey(const Key('newPasswordField')),
        'ValidPass123',
      );
      await t.enterText(
        find.byKey(const Key('confirmPasswordField')),
        'Different123A',
      );
      await t.tap(find.text('Save password'));
      await t.pump();
      expect(find.text('Passwords do not match'), findsOneWidget);

      await t.enterText(
        find.byKey(const Key('confirmPasswordField')),
        'ValidPass123',
      );
      await t.tap(find.text('Save password'));
      await _settle(t);
      final post = e.adapter.requests.singleWhere((r) => r.method == 'POST');
      expect(post.path, '/auth/password/reset');
      expect(post.data, {
        'identifier': 'exec@atol.local',
        'code': '123456',
        'newPassword': 'ValidPass123',
      });
    });

    testWidgets('a wrong OTP is shown under the digits', (t) async {
      await _open(t, const ResetPasswordScreen(args: _resetArgs), {
        'POST /auth/password/reset': (o) =>
            jsonResponse(401, problem('OTP_INVALID', 401)),
      });
      await t.enterText(find.byKey(const Key('resetOtpField')), '123456');
      await t.enterText(
        find.byKey(const Key('newPasswordField')),
        'ValidPass123',
      );
      await t.enterText(
        find.byKey(const Key('confirmPasswordField')),
        'ValidPass123',
      );
      await t.ensureVisible(find.text('Save password'));
      await t.tap(find.text('Save password'));
      await _settle(t);
      expect(find.text('Wrong OTP. Check and try again.'), findsOneWidget);
    });

    test('forgot and reset pages are reachable while signed out', () {
      for (final p in [Routes.forgotPassword, Routes.resetPassword]) {
        expect(
          authRedirect(
            status: SessionStatus.unauthenticated,
            location: Uri.parse(p),
          ),
          isNull,
        );
      }
    });
  });

  group('forced password change', () {
    test('the router allows nothing else while the flag is set', () {
      String? go(String p, {bool must = true}) => authRedirect(
        status: SessionStatus.authenticated,
        location: Uri.parse(p),
        mustChangePassword: must,
      );
      expect(go('/home'), Routes.changePassword);
      expect(go('/tasks'), Routes.changePassword);
      expect(go(Routes.login), Routes.changePassword);
      expect(go(Routes.changePassword), isNull);
      // once changed, the screen is not a place to stay
      expect(go(Routes.changePassword, must: false), Routes.home);
      expect(go('/home', must: false), isNull);
    });

    test(
      'the session carries the flag until the password is changed',
      () async {
        SharedPreferences.setMockInitialValues({});
        final prefs = await SharedPreferences.getInstance();
        final c = ProviderContainer(
          overrides: [
            sharedPreferencesProvider.overrideWithValue(prefs),
            tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
          ],
        );
        addTearDown(c.dispose);
        await Future<void>.delayed(Duration.zero);
        final n = c.read(sessionControllerProvider.notifier)
          ..signedIn(const AuthUser(name: 'Asha', mustChangePassword: true));
        expect(c.read(sessionControllerProvider).mustChangePassword, isTrue);
        n.passwordChanged();
        final s = c.read(sessionControllerProvider);
        expect(s.mustChangePassword, isFalse);
        expect(s.status, SessionStatus.authenticated);
        expect(s.userName, 'Asha');
        // a restored session learns it from the API's answer
        n.passwordChangeRequired();
        expect(c.read(sessionControllerProvider).mustChangePassword, isTrue);
      },
    );

    testWidgets('validates, then posts the current and the new password', (
      t,
    ) async {
      final e = await _open(t, const ChangePasswordScreen(), {
        'POST /me/password': (o) => jsonResponse(204, null),
      });
      expect(find.text('Set a new password'), findsWidgets);
      await t.enterText(
        find.byKey(const Key('currentPasswordField')),
        'Temp-Pass-1234',
      );
      await t.enterText(find.byKey(const Key('newPasswordField')), 'short');
      await t.enterText(find.byKey(const Key('confirmPasswordField')), 'short');
      await t.ensureVisible(find.text('Save password'));
      await t.tap(find.text('Save password'));
      await t.pump();
      expect(find.text('Use at least 10 characters'), findsOneWidget);
      expect(e.adapter.requests.where((r) => r.method == 'POST'), isEmpty);

      await t.enterText(
        find.byKey(const Key('newPasswordField')),
        'ValidPass123',
      );
      await t.enterText(
        find.byKey(const Key('confirmPasswordField')),
        'ValidPass123',
      );
      await t.tap(find.text('Save password'));
      await _settle(t);
      final post = e.adapter.requests.singleWhere((r) => r.method == 'POST');
      expect(post.path, '/me/password');
      expect(post.data, {
        'currentPassword': 'Temp-Pass-1234',
        'newPassword': 'ValidPass123',
      });
    });

    testWidgets('a wrong temporary password is shown in Hindi too', (t) async {
      await _open(t, const ChangePasswordScreen(), {
        'POST /me/password': (o) =>
            jsonResponse(401, problem('INVALID_CREDENTIALS', 401)),
      }, language: 'hi');
      await t.enterText(
        find.byKey(const Key('currentPasswordField')),
        'Wrong-Pass-1234',
      );
      await t.enterText(
        find.byKey(const Key('newPasswordField')),
        'ValidPass123',
      );
      await t.enterText(
        find.byKey(const Key('confirmPasswordField')),
        'ValidPass123',
      );
      await t.ensureVisible(find.text('पासवर्ड सेव करें'));
      await t.tap(find.text('पासवर्ड सेव करें'));
      await _settle(t);
      expect(find.byType(ChangePasswordScreen), findsOneWidget);
      expect(find.text('नया पासवर्ड बनाएँ'), findsWidgets);
    });
  });

  group('biometric unlock (US-M21-16)', () {
    late _FakeBio bio;
    late MemoryBiometricStore store;
    late DateTime now;
    late ProviderContainer c;

    Future<void> boot({
      Flavor flavor = Flavor.management,
      bool enabled = true,
      String sig = 'fingerprint',
    }) async {
      bio = _FakeBio()..sig = sig;
      store = MemoryBiometricStore()
        ..enabled = enabled
        ..signature = 'fingerprint';
      now = DateTime(2026, 12, 5, 10);
      // sign-out clears local data, so the session needs a database and prefs
      SharedPreferences.setMockInitialValues({});
      final prefs = await SharedPreferences.getInstance();
      final db = AppDatabase.memory();
      addTearDown(db.close);
      c = ProviderContainer(
        retry: (_, _) => null,
        overrides: [
          databaseProvider.overrideWithValue(db),
          sharedPreferencesProvider.overrideWithValue(prefs),
          flavorConfigProvider.overrideWithValue(
            FlavorConfig(flavor: flavor, apiBaseUrl: 'http://x', env: 'test'),
          ),
          biometricAuthenticatorProvider.overrideWithValue(bio),
          biometricStoreProvider.overrideWithValue(store),
          biometricClockProvider.overrideWithValue(() => now),
          tokenStoreProvider.overrideWithValue(
            MemoryTokenStore()..refresh = 'r',
          ),
          authRepositoryProvider.overrideWithValue(FakeAuthRepository()),
        ],
      );
      addTearDown(c.dispose);
      c.read(sessionControllerProvider);
      await Future<void>.delayed(const Duration(milliseconds: 20));
    }

    test('enabled: app start locks, a good check unlocks', () async {
      await boot();
      await c.read(biometricControllerProvider.notifier).startup();
      expect(c.read(biometricControllerProvider).locked, isTrue);
      bio.results = [true];
      await c.read(biometricControllerProvider.notifier).unlock('x');
      expect(c.read(biometricControllerProvider).locked, isFalse);
      expect(
        c.read(sessionControllerProvider).status,
        SessionStatus.authenticated,
      );
    });

    test('not enabled, or another flavor: never locks', () async {
      await boot(enabled: false);
      await c.read(biometricControllerProvider.notifier).startup();
      expect(c.read(biometricControllerProvider).locked, isFalse);
      await boot(flavor: Flavor.team);
      await c.read(biometricControllerProvider.notifier).startup();
      expect(c.read(biometricControllerProvider).locked, isFalse);
    });

    test('three failed tries end the session: password required', () async {
      await boot();
      final ctl = c.read(biometricControllerProvider.notifier);
      await ctl.startup();
      bio.results = [false, false, false];
      await ctl.unlock('x');
      await ctl.unlock('x');
      expect(c.read(biometricControllerProvider).failures, 2);
      expect(c.read(biometricControllerProvider).locked, isTrue);
      await ctl.unlock('x');
      final s = c.read(sessionControllerProvider);
      expect(s.status, SessionStatus.unauthenticated);
      expect(s.notice, SessionNotice.biometricFailed);
      expect(c.read(biometricControllerProvider).locked, isFalse);
      expect(
        store.enabled,
        isTrue,
        reason: 'the choice survives; the password unlocks again',
      );
    });

    test(
      'biometric set changed: password once, the choice is cleared',
      () async {
        await boot(sig: 'face,fingerprint');
        await c.read(biometricControllerProvider.notifier).startup();
        final s = c.read(sessionControllerProvider);
        expect(s.status, SessionStatus.unauthenticated);
        expect(s.notice, SessionNotice.biometricChanged);
        expect(store.enabled, isFalse);
        expect(c.read(biometricControllerProvider).locked, isFalse);
      },
    );

    test('back after 5 minutes locks, after 4 does not', () async {
      await boot();
      final ctl = c.read(biometricControllerProvider.notifier);
      await ctl.startup();
      bio.results = [true];
      await ctl.unlock('x');
      ctl.onPaused();
      now = now.add(const Duration(minutes: 4));
      await ctl.onResumed();
      expect(c.read(biometricControllerProvider).locked, isFalse);
      ctl.onPaused();
      now = now.add(const Duration(minutes: 5));
      await ctl.onResumed();
      expect(c.read(biometricControllerProvider).locked, isTrue);
    });

    test(
      'enable needs a sensor and a good check, stores the signature',
      () async {
        await boot(enabled: false);
        final ctl = c.read(biometricControllerProvider.notifier);
        bio.available = false;
        expect(await ctl.enable('x'), isFalse);
        bio
          ..available = true
          ..results = [false];
        expect(await ctl.enable('x'), isFalse);
        bio.results = [true];
        expect(await ctl.enable('x'), isTrue);
        expect(store.enabled, isTrue);
        expect(store.signature, 'fingerprint');
        await ctl.disable();
        expect(store.enabled, isFalse);
      },
    );

    testWidgets('lock screen prompts by itself; "use password" signs out', (
      t,
    ) async {
      bio = _FakeBio()..results = [false];
      store = MemoryBiometricStore()
        ..enabled = true
        ..signature = 'fingerprint';
      t.view
        ..physicalSize = const Size(720, 2400)
        ..devicePixelRatio = 2;
      addTearDown(t.view.reset);
      final container = await pumpApp(
        t,
        const BiometricLockScreen(),
        flavor: Flavor.management,
        overrides: [
          biometricAuthenticatorProvider.overrideWithValue(bio),
          biometricStoreProvider.overrideWithValue(store),
          tokenStoreProvider.overrideWithValue(
            MemoryTokenStore()..refresh = 'r',
          ),
          authRepositoryProvider.overrideWithValue(FakeAuthRepository()),
          offlineProvider.overrideWith((ref) => Stream.value(false)),
        ],
      );
      container.read(sessionControllerProvider);
      await _settle(t);
      await container.read(biometricControllerProvider.notifier).startup();
      await _settle(t);
      expect(find.text('App locked'), findsOneWidget);
      expect(find.text('Unlock'), findsOneWidget);
      expect(find.text('Use password instead'), findsOneWidget);
      await t.tap(find.text('Unlock'));
      await _settle(t);
      expect(find.text('Not recognised. 2 tries left.'), findsOneWidget);
      expectTouchTargets(t);
      await t.ensureVisible(find.text('Use password instead'));
      await t.tap(find.text('Use password instead'));
      await _settle(t);
      expect(
        container.read(sessionControllerProvider).status,
        SessionStatus.unauthenticated,
      );
    });
  });
}
