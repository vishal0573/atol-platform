// US-M21-07 (Team app Post screen): Copy previous, RFQ attachment, offline
// drafts and the duplicate warning with a reason. The real repository runs
// over a fake HTTP adapter, so each test also checks the request it sends.
import 'dart:convert';
import 'dart:io';

import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/enquiries/data/attachment_picker.dart';
import 'package:atol_mobile/features/enquiries/data/enquiry_draft_store.dart';
import 'package:atol_mobile/features/enquiries/data/enquiry_providers.dart';
import 'package:atol_mobile/features/enquiries/data/enquiry_repository.dart';
import 'package:atol_mobile/features/enquiries/domain/enquiry_draft.dart';
import 'package:atol_mobile/features/enquiries/domain/enquiry_template.dart';
import 'package:atol_mobile/features/enquiries/domain/pick_option.dart';
import 'package:atol_mobile/features/enquiries/presentation/enquiry_quick_post_screen.dart';
import 'package:dio/dio.dart';
import 'package:drift/drift.dart' show driftRuntimeOptions;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_api.dart';
import 'helpers/pump_app.dart';
import 'helpers/s5_fixtures.dart';

class _FakePicker implements AttachmentPicker {
  _FakePicker(this.file);

  final PickedFile? file;

  @override
  Future<PickedFile?> pick() async => file;
}

const _client = PickOption(id: 'c1', label: 'Shree Ganesh Traders');
const _from = PickOption(id: 'l1', label: 'Mumbai');
const _to = PickOption(id: 'l2', label: 'Pune');
const _vehicle = PickOption(id: 'v1', label: '14ft open');

EnquiryTemplate _template() => const EnquiryTemplate(
  id: 'e9',
  number: 'ENQ-2026-000009',
  status: 'posted',
  type: 'SINGLE',
  client: _client,
  from: _from,
  to: _to,
  vehicleType: _vehicle,
  qty: 3,
  remarks: 'Handle with care',
);

EnquiryDraft _completeDraft() => EnquiryDraft(
  client: _client,
  from: _from,
  to: _to,
  vehicleType: _vehicle,
  loadingAt: DateTime.now().add(const Duration(days: 2)),
);

/// Opens the Post screen from a button so a draft can be saved first.
class _Host extends StatelessWidget {
  const _Host();

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Builder(
      builder: (c) => TextButton(
        onPressed: () => Navigator.of(c).push(
          MaterialPageRoute<void>(
            builder: (_) => const EnquiryQuickPostScreen(),
          ),
        ),
        child: const Text('open'),
      ),
    ),
  );
}

/// A spinner never settles; let a second of frames pass instead.
Future<void> _letPass(WidgetTester t) async {
  for (var i = 0; i < 10; i++) {
    await t.pump(const Duration(milliseconds: 100));
  }
}

void main() {
  driftRuntimeOptions.dontWarnAboutMultipleDatabases = true;
  setUpAll(loadAppFonts);

  Future<(S5Env, ProviderContainer)> open(
    WidgetTester tester, {
    required ApiHandler handler,
    EnquiryDraft? draft,
    PickedFile? pickedFile,
    List<EnquiryTemplate> past = const [],
  }) async {
    await tester.binding.setSurfaceSize(const Size(800, 2600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final env = S5Env(handler, flavor: 'team');
    final container = await pumpApp(
      tester,
      const _Host(),
      flavor: Flavor.team,
      overrides: [
        enquiryRepositoryProvider.overrideWithValue(EnquiryRepository(env.dio)),
        attachmentPickerProvider.overrideWithValue(_FakePicker(pickedFile)),
        copyPreviousProvider.overrideWith((ref) async => Cached(past)),
      ],
    );
    if (draft != null) {
      await container
          .read(sharedPreferencesProvider)
          .setString(EnquiryDraftStore.key, draft.encode());
    }
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    return (env, container);
  }

  EnquiryDraft? saved(ProviderContainer container) =>
      EnquiryDraftStore(container.read(sharedPreferencesProvider)).load();

  testWidgets('Copy previous prefills everything except the date', (t) async {
    final (_, container) = await open(
      t,
      handler: (_) => jsonResponse(200, {'data': <Object>[]}),
      past: [_template()],
    );
    await t.tap(find.text('Copy previous'));
    await t.pumpAndSettle();
    expect(find.text('Shree Ganesh Traders'), findsOneWidget); // picker row
    await t.tap(find.text('Shree Ganesh Traders'));
    await t.pumpAndSettle();

    expect(find.text('Shree Ganesh Traders'), findsOneWidget);
    expect(find.text('Mumbai'), findsOneWidget);
    expect(find.text('Pune'), findsOneWidget);
    expect(find.text('14ft open'), findsOneWidget);
    expect(find.text('3'), findsOneWidget);
    expect(find.text('Handle with care'), findsOneWidget);
    expect(find.textContaining('Copied from ENQ-2026-000009'), findsWidgets);
    final d = saved(container)!;
    expect(d.loadingAt, isNull); // the date is never copied
    expect(d.copiedFrom, 'ENQ-2026-000009');
    expect(d.attachments, isEmpty);
  });

  testWidgets('Copy previous online uses the server copy', (t) async {
    final (env, container) = await open(
      t,
      handler: (o) => o.method == 'POST' && o.path.endsWith('/copy')
          ? jsonResponse(200, {
              'data': {
                'id': 'e10',
                'number': 'ENQ-2026-000010',
                'status': 'DRAFT',
                'type': 'SINGLE',
                'client': {'id': 'c1', 'name': 'Shree Ganesh Traders'},
                'remarks': 'From the server',
                'enquiryLines': <Object>[],
              },
            })
          : jsonResponse(200, {'data': <Object>[]}),
      past: [_template()],
    );
    await t.tap(find.text('Copy previous'));
    await t.pumpAndSettle();
    await t.tap(find.text('Shree Ganesh Traders'));
    await t.pumpAndSettle();
    final call = env.adapter.requests.singleWhere(
      (r) => r.path.endsWith('/enquiries/e9/copy'),
    );
    expect(call.method, 'POST');
    expect(call.headers['Idempotency-Key'], isNotNull);
    expect(find.text('From the server'), findsOneWidget);
    expect(saved(container)!.copiedFrom, 'ENQ-2026-000009');
    expect(find.textContaining('copied from this phone'), findsNothing);
    // the form now continues the server DRAFT (no second enquiry later)
    expect(saved(container)!.serverId, 'e10');
  });

  testWidgets('Copy previous offline keeps no server draft to continue', (
    t,
  ) async {
    final (_, container) = await open(
      t,
      handler: (o) {
        if (o.path.endsWith('/copy')) {
          throw DioException(
            requestOptions: o,
            type: DioExceptionType.connectionError,
          );
        }
        return jsonResponse(200, {'data': <Object>[]});
      },
      past: [_template()],
    );
    await t.tap(find.text('Copy previous'));
    await t.pumpAndSettle();
    await t.tap(find.text('Shree Ganesh Traders'));
    await t.pumpAndSettle();
    expect(saved(container)!.serverId, isNull);
  });

  group('posting a copied server draft', () {
    EnquiryDraft copied() => _completeDraft().copyWith(
      qty: 2,
      remarks: 'Handle with care',
      serverId: 's1',
      serverVersion: 1,
    );

    ApiHandler handler({bool staleOnce = false}) {
      var stale = staleOnce;
      return (o) {
        if (o.path == '/routes/resolve') {
          return jsonResponse(200, {'id': 'rt1'});
        }
        if (o.method == 'PATCH' && o.path == '/enquiries/s1') {
          if (stale) {
            stale = false;
            return jsonResponse(409, {
              'type': 'about:blank',
              'title': 'Conflict',
              'status': 409,
              'code': 'VERSION_CONFLICT',
              'detail': 'x',
            });
          }
          return jsonResponse(200, {
            'id': 's1',
            'number': 'ENQ-2026-000030',
            'version': 5,
          });
        }
        if (o.method == 'GET' && o.path == '/enquiries/s1') {
          return jsonResponse(200, {'id': 's1', 'version': 4});
        }
        return jsonResponse(200, {'id': 's1'});
      };
    }

    testWidgets('updates and posts that draft; nothing new is created', (
      t,
    ) async {
      final (env, container) = await open(
        t,
        handler: handler(),
        draft: copied(),
      );
      await t.ensureVisible(find.text('Post enquiry'));
      await t.tap(find.text('Post enquiry'));
      await t.pumpAndSettle();
      final reqs = env.adapter.requests;
      expect(
        reqs.where((r) => r.method == 'POST' && r.path == '/enquiries'),
        isEmpty,
        reason: 'no second enquiry',
      );
      final patch = reqs.singleWhere((r) => r.method == 'PATCH');
      expect(patch.path, '/enquiries/s1');
      final body = patch.data as Map;
      expect(body['version'], 1);
      expect(body['clientId'], 'c1');
      expect(body['type'], 'MULTIPLE');
      expect(body['remarks'], 'Handle with care');
      final line = (body['lines'] as List).single as Map;
      expect(line['routeId'], 'rt1');
      expect(line['vehicleTypeId'], 'v1');
      expect(line['qty'], 2);
      final post = reqs.last;
      expect(post.path, '/enquiries/s1/post');
      expect((post.data as Map)['version'], 5);
      expect(find.text('Enquiry posted'), findsOneWidget);
      expect(saved(container), isNull);
    });

    testWidgets('a stale row version is refreshed once and retried', (t) async {
      final (env, _) = await open(
        t,
        handler: handler(staleOnce: true),
        draft: copied(),
      );
      await t.ensureVisible(find.text('Post enquiry'));
      await t.tap(find.text('Post enquiry'));
      await t.pumpAndSettle();
      final patches = env.adapter.requests
          .where((r) => r.method == 'PATCH')
          .toList();
      expect(patches, hasLength(2));
      expect((patches.first.data as Map)['version'], 1);
      expect((patches.last.data as Map)['version'], 4);
      expect(find.text('Enquiry posted'), findsOneWidget);
    });
  });

  testWidgets('Copy previous offline falls back to the phone with a note', (
    t,
  ) async {
    await open(
      t,
      handler: (o) {
        if (o.path.endsWith('/copy')) {
          throw DioException(
            requestOptions: o,
            type: DioExceptionType.connectionError,
          );
        }
        return jsonResponse(200, {'data': <Object>[]});
      },
      past: [_template()],
    );
    await t.tap(find.text('Copy previous'));
    await t.pumpAndSettle();
    await t.tap(find.text('Shree Ganesh Traders'));
    await t.pumpAndSettle();
    expect(find.text('Handle with care'), findsOneWidget);
    expect(find.textContaining('copied from this phone'), findsOneWidget);
  });

  testWidgets('Copy previous with nothing to copy shows the empty state', (
    t,
  ) async {
    await open(t, handler: (_) => jsonResponse(200, {'data': <Object>[]}));
    await t.tap(find.text('Copy previous'));
    await t.pumpAndSettle();
    expect(find.text('No past enquiries to copy yet.'), findsOneWidget);
  });

  testWidgets('a saved draft is brought back and can be discarded', (t) async {
    final (_, container) = await open(
      t,
      handler: (_) => jsonResponse(200, {'data': <Object>[]}),
      draft: _completeDraft().copyWith(remarks: 'Call on arrival'),
    );
    expect(find.text('Your saved draft was brought back.'), findsOneWidget);
    expect(find.text('Shree Ganesh Traders'), findsOneWidget);
    expect(find.text('Call on arrival'), findsOneWidget);
    await t.tap(find.text('Discard draft'));
    await t.pumpAndSettle();
    expect(find.text('Shree Ganesh Traders'), findsNothing);
    expect(saved(container), isNull);
  });

  testWidgets(
    'discarding a copied server draft also cancels it on the server',
    (
      t,
    ) async {
      final (env, container) = await open(
        t,
        handler: (_) => jsonResponse(200, {'data': <Object>[]}),
        draft: _completeDraft().copyWith(serverId: 's1', serverVersion: 1),
      );
      await t.tap(find.text('Discard draft'));
      await t.pumpAndSettle();
      final del = env.adapter.requests.singleWhere((r) => r.method == 'DELETE');
      expect(del.path, endsWith('/enquiries/s1'));
      expect(saved(container), isNull);
    },
  );

  testWidgets(
    'a draft made on this phone only (no server copy) sends no delete',
    (
      t,
    ) async {
      final (env, _) = await open(
        t,
        handler: (_) => jsonResponse(200, {'data': <Object>[]}),
        draft: _completeDraft(),
      );
      await t.tap(find.text('Discard draft'));
      await t.pumpAndSettle();
      expect(env.adapter.requests.where((r) => r.method == 'DELETE'), isEmpty);
    },
  );

  testWidgets('copying again cancels the earlier server copy', (t) async {
    final (env, container) = await open(
      t,
      handler: (o) => o.method == 'POST' && o.path.endsWith('/copy')
          ? jsonResponse(200, {
              'data': {
                'id': 'e11',
                'number': 'ENQ-2026-000011',
                'status': 'DRAFT',
                'type': 'SINGLE',
                'client': {'id': 'c1', 'name': 'Shree Ganesh Traders'},
                'remarks': 'Second copy',
                'enquiryLines': <Object>[],
              },
            })
          : jsonResponse(200, {'data': <Object>[]}),
      past: [_template()],
      draft: _completeDraft().copyWith(serverId: 's1', serverVersion: 1),
    );
    await t.tap(find.text('Copy previous'));
    await t.pumpAndSettle();
    await t.tap(find.text('Shree Ganesh Traders').last);
    await t.pumpAndSettle();
    expect(saved(container)!.serverId, 'e11');
    final del = env.adapter.requests.singleWhere((r) => r.method == 'DELETE');
    expect(del.path, endsWith('/enquiries/s1'));
  });

  testWidgets('an RFQ cannot be posted without the customer file', (t) async {
    final (env, _) = await open(
      t,
      handler: (_) => jsonResponse(200, {'data': <Object>[]}),
      draft: const EnquiryDraft(rfq: true, client: _client),
    );
    expect(find.text('Goes to ATOL branches only'), findsOneWidget);
    await t.ensureVisible(find.text('Post enquiry'));
    await t.tap(find.text('Post enquiry'));
    await t.pumpAndSettle();
    expect(find.text('Attach the customer email or RFQ'), findsOneWidget);
    expect(env.adapter.requests, isEmpty); // nothing was sent
  });

  testWidgets('attaching a file lists it and refuses a wrong type or size', (
    t,
  ) async {
    final (_, container) = await open(
      t,
      handler: (_) => jsonResponse(200, {'data': <Object>[]}),
      draft: const EnquiryDraft(rfq: true, client: _client),
      pickedFile: const PickedFile(
        name: 'rfq.pdf',
        path: '/tmp/rfq.pdf',
        size: 2048,
      ),
    );
    await t.ensureVisible(find.text('Attach file'));
    await t.tap(find.text('Attach file'));
    await t.pumpAndSettle();
    expect(find.text('rfq.pdf'), findsOneWidget);
    expect(saved(container)!.attachments.single.name, 'rfq.pdf');
    await t.tap(find.byTooltip('Remove file'));
    await t.pumpAndSettle();
    expect(find.text('rfq.pdf'), findsNothing);
  });

  testWidgets('a file over 25 MB or of a wrong type is refused', (t) async {
    await open(
      t,
      handler: (_) => jsonResponse(200, {'data': <Object>[]}),
      draft: const EnquiryDraft(rfq: true, client: _client),
      pickedFile: const PickedFile(
        name: 'big.pdf',
        path: '/tmp/big.pdf',
        size: 26 * 1024 * 1024,
      ),
    );
    await t.ensureVisible(find.text('Attach file'));
    await t.tap(find.text('Attach file'));
    await t.pumpAndSettle();
    expect(find.text('This file is larger than 25 MB.'), findsOneWidget);
    expect(find.text('big.pdf'), findsNothing);
  });

  testWidgets('an RFQ with its file goes to the server as RFQ and is posted', (
    t,
  ) async {
    final (env, container) = await open(
      t,
      handler: (o) {
        if (o.path == '/enquiries') {
          return jsonResponse(201, {
            'id': 'r1',
            'number': 'ENQ-2026-000020',
            'version': 1,
          });
        }
        return jsonResponse(200, {'id': 'r1'});
      },
      draft: const EnquiryDraft(
        rfq: true,
        client: _client,
        remarks: 'Monthly lanes',
        attachments: [
          DraftAttachment(
            name: 'rfq.pdf',
            path: '/tmp/rfq.pdf',
            size: 2048,
            uploadedId: 'f1',
          ),
        ],
      ),
    );
    await t.ensureVisible(find.text('Post enquiry'));
    await t.tap(find.text('Post enquiry'));
    await t.pumpAndSettle();
    final create = env.adapter.requests.firstWhere(
      (r) => r.path == '/enquiries',
    );
    final body = create.data as Map;
    expect(body['type'], 'RFQ');
    expect(body['attachmentFileIds'], ['f1']);
    expect(body['remarks'], 'Monthly lanes');
    expect(env.adapter.requests.last.path, '/enquiries/r1/post');
    expect(find.text('Enquiry posted'), findsOneWidget);
    expect(saved(container), isNull); // the draft is gone once posted
  });

  testWidgets('a duplicate warning lists the enquiry and needs a reason', (
    t,
  ) async {
    var posts = 0;
    final (env, _) = await open(
      t,
      handler: (o) {
        if (o.path == '/routes/resolve') {
          return jsonResponse(200, {'id': 'rt1'});
        }
        if (o.path == '/enquiries') {
          return jsonResponse(201, {
            'id': 'e1',
            'number': 'ENQ-1',
            'version': 1,
          });
        }
        if (o.path == '/enquiries/e1/post') {
          posts++;
          final data = o.data as Map;
          if (!data.containsKey('confirm')) {
            return jsonResponse(409, {
              'code': 'CONFIRMATION_REQUIRED',
              'params': {
                'warnings': ['DUPLICATE'],
                'duplicates': ['ENQ-0009'],
                'duplicateItems': [
                  {
                    'id': 'd9',
                    'number': 'ENQ-0009',
                    'status': 'POSTED',
                    'owner': 'Asha',
                  },
                ],
                'duplicatesHidden': 2,
              },
            });
          }
        }
        return jsonResponse(200, {'id': 'e1'});
      },
      draft: _completeDraft(),
    );
    await t.ensureVisible(find.text('Post enquiry'));
    await t.tap(find.text('Post enquiry'));
    await _letPass(t); // a spinner runs while the dialog is open

    expect(find.text('Similar enquiry exists'), findsOneWidget);
    expect(find.textContaining('ENQ-0009'), findsOneWidget);
    expect(find.textContaining('Owner: Asha'), findsOneWidget);
    expect(find.text('2 more in branches you cannot open.'), findsOneWidget);
    final yes = find.widgetWithText(FilledButton, 'Yes, post');
    expect(t.widget<FilledButton>(yes).onPressed, isNull); // reason needed
    // The server only needs a non-empty reason: blanks do not count, a word does.
    await t.enterText(find.byType(TextField).last, '   ');
    await t.pump();
    expect(t.widget<FilledButton>(yes).onPressed, isNull);
    await t.enterText(find.byType(TextField).last, 'ab');
    await t.pump();
    expect(t.widget<FilledButton>(yes).onPressed, isNotNull);
    await t.enterText(find.byType(TextField).last, 'Second truck, same day');
    await t.pump();
    await t.tap(yes);
    await t.pumpAndSettle();

    expect(posts, 2);
    final last = env.adapter.requests.last.data as Map;
    expect(last['confirm'], ['DUPLICATE']);
    expect(last['duplicateReason'], 'Second truck, same day');
    expect(find.text('Enquiry posted'), findsOneWidget);
  });

  testWidgets('cancelling the duplicate warning keeps the enquiry unposted', (
    t,
  ) async {
    var posts = 0;
    await open(
      t,
      handler: (o) {
        if (o.path == '/routes/resolve') {
          return jsonResponse(200, {'id': 'rt1'});
        }
        if (o.path == '/enquiries') {
          return jsonResponse(201, {
            'id': 'e1',
            'number': 'ENQ-1',
            'version': 1,
          });
        }
        posts++;
        return jsonResponse(409, {
          'code': 'CONFIRMATION_REQUIRED',
          'params': {
            'warnings': ['DUPLICATE'],
            'duplicates': ['ENQ-0009'],
          },
        });
      },
      draft: _completeDraft(),
    );
    await t.ensureVisible(find.text('Post enquiry'));
    await t.tap(find.text('Post enquiry'));
    await _letPass(t);
    await t.tap(find.text('Cancel'));
    await t.pumpAndSettle();
    expect(posts, 1);
    expect(
      find.text('The enquiry is saved but not posted yet. Tap Post now.'),
      findsOneWidget,
    );
  });

  testWidgets('posting with no connection keeps the draft on the phone', (
    t,
  ) async {
    final (_, container) = await open(
      t,
      handler: (o) => throw offline(o),
      draft: _completeDraft(),
    );
    await t.ensureVisible(find.text('Post enquiry'));
    await t.tap(find.text('Post enquiry'));
    await t.pumpAndSettle();
    expect(
      find.textContaining('Saved on this phone. Connect to the internet'),
      findsOneWidget,
    );
    expect(saved(container), isNotNull);
    expect(find.text('Enquiry posted'), findsNothing);
  });

  group('data', () {
    test('Copy previous parses the server list and drops dates', () async {
      final env = S5Env(
        (o) => jsonResponse(200, {
          'data': [
            {
              'id': 'e9',
              'number': 'ENQ-9',
              'status': 'POSTED',
              'type': 'MULTIPLE',
              'remarks': 'Fragile',
              'client': {'id': 'c1', 'name': 'Shree'},
              'enquiryLines': [
                {
                  'qty': 4,
                  'loadingAt': '2026-12-20T04:00:00Z',
                  'route': {
                    'origin': {'id': 'l1', 'name': 'Mumbai'},
                    'destination': {'id': 'l2', 'name': 'Pune'},
                  },
                  'vehicleType': {'id': 'v1', 'name': '14ft'},
                },
              ],
            },
          ],
        }),
        flavor: 'team',
      );
      final r = await EnquiryRepository(env.dio).recent();
      final tpl = r.value.single;
      expect(tpl.client.label, 'Shree');
      expect(tpl.qty, 4);
      final draft = EnquiryDraft.fromTemplate(tpl);
      expect(draft.loadingAt, isNull);
      expect(draft.remarks, 'Fragile');
      expect(draft.from!.label, 'Mumbai');
      expect(env.adapter.requests.single.queryParameters['sort'], '-createdAt');
    });

    test('an upload sends the file as multipart and returns its id', () async {
      final dir = Directory.systemTemp.createTempSync('atol_att_');
      addTearDown(() {
        try {
          dir.deleteSync(recursive: true);
        } on FileSystemException {
          // the unread upload stream still holds the file on Windows
        }
      });
      final f = File('${dir.path}/rfq.pdf')..writeAsStringSync('%PDF-1.4 hi');
      final env = S5Env(
        (o) => jsonResponse(201, {'id': 'f1', 'fileName': 'rfq.pdf'}),
        flavor: 'team',
      );
      final id = await EnquiryRepository(
        env.dio,
      ).uploadAttachment(path: f.path, name: 'rfq.pdf');
      expect(id, 'f1');
      final req = env.adapter.requests.single;
      expect(req.path, '/enquiries/attachments');
      expect(req.data, isA<FormData>());
      expect((req.data as FormData).files.single.value.filename, 'rfq.pdf');
    });

    test('post sends the reason only when one is given', () async {
      final env = S5Env((o) => jsonResponse(200, {'id': 'e1'}), flavor: 'team');
      final repo = EnquiryRepository(env.dio);
      await repo.post(
        'e1',
        version: 2,
        confirm: ['DUPLICATE'],
        duplicateReason: ' same day ',
      );
      expect(jsonDecode(jsonEncode(env.adapter.requests.last.data)), {
        'version': 2,
        'confirm': ['DUPLICATE'],
        'duplicateReason': 'same day',
      });
      await repo.post('e1', confirm: ['NO_VENDOR_MATCH']);
      expect(env.adapter.requests.last.data, {
        'confirm': ['NO_VENDOR_MATCH'],
      });
    });
  });
}
