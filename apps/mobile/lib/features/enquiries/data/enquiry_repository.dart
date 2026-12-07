import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/features/enquiries/domain/enquiry_template.dart';
import 'package:atol_mobile/features/enquiries/domain/pick_option.dart';
import 'package:dio/dio.dart';

/// Result of creating an enquiry (before posting).
class CreatedEnquiry {
  const CreatedEnquiry({required this.id, required this.number, this.version});

  final String id;
  final String number;
  final int? version;
}

/// Pickers and the quick-post calls of the Team app (ATOL-313).
class EnquiryRepository {
  EnquiryRepository(this.dio);

  final Dio dio;

  /// The caller's recent enquiries to copy from, newest first. The server
  /// scopes the list; offline the last saved answer is shown.
  Future<Cached<List<EnquiryTemplate>>> recent({JsonCacheStore? cache}) {
    Future<Object?> load() => guardApi(
      () async => (await dio.get<dynamic>(
        '/enquiries',
        queryParameters: {'pageSize': 30, 'sort': '-createdAt'},
      )).data,
    );
    List<EnquiryTemplate> parse(Object? j) =>
        asJsonList(
              j,
            )
            .map(EnquiryTemplate.fromJson)
            .where((t) => t.client.id.isNotEmpty)
            .toList();
    if (cache == null) return load().then((j) => Cached(parse(j)));
    return cache.fetch(key: 'team:copy-previous', load: load, parse: parse);
  }

  /// `POST /enquiries/:id/copy`: the server copies what the caller may see
  /// (it drops the target rate without the permission and never copies dates).
  Future<EnquiryTemplate> copyOnServer(String id, String idempotencyKey) =>
      guardApi(() async {
        final res = await dio.post<dynamic>(
          '/enquiries/$id/copy',
          options: Options(headers: {'Idempotency-Key': idempotencyKey}),
        );
        return EnquiryTemplate.fromJson(asJsonMap(res.data));
      });

  /// `DELETE /enquiries/:id`: throws away a copied draft that was never posted
  /// (the server allows only its creator, only a DRAFT). Already gone (404)
  /// counts as done.
  Future<void> discardDraft(String id) => guardApi(() async {
    try {
      await dio.delete<dynamic>('/enquiries/$id');
    } on DioException catch (e) {
      if (e.response?.statusCode != 404) rethrow;
    }
  });

  /// `PATCH /enquiries/:id` on the DRAFT that "Copy previous" made: the form's
  /// values go onto that enquiry (client included, DRAFT only), so posting
  /// reuses it instead of creating a second one. A stale row version (the
  /// answer of an earlier call was lost) is refreshed once and retried.
  Future<CreatedEnquiry> updateDraft({
    required String id,
    required int? version,
    required String clientId,
    required Map<String, dynamic> body,
  }) => guardApi(() async {
    Future<CreatedEnquiry> send(int? v) async {
      final res = await dio.patch<dynamic>(
        '/enquiries/$id',
        data: {'version': ?v, 'clientId': clientId, ...body},
      );
      final j = asJsonMap(res.data);
      return CreatedEnquiry(
        id: asString(j['id']) ?? id,
        number: asString(j['number']) ?? '',
        version: (j['version'] as num?)?.toInt(),
      );
    }

    try {
      if (version != null) return await send(version);
    } on DioException catch (e) {
      if (failureFrom(e).code != 'VERSION_CONFLICT') rethrow;
    }
    final cur = await dio.get<dynamic>('/enquiries/$id');
    return send((asJsonMap(cur.data)['version'] as num?)?.toInt());
  });

  /// `POST /enquiries/attachments`: stores the customer's email / RFQ file
  /// and returns its id for `attachmentFileIds`.
  Future<String> uploadAttachment({
    required String path,
    required String name,
  }) => guardApi(() async {
    final res = await dio.post<dynamic>(
      '/enquiries/attachments',
      data: FormData.fromMap({
        'file': await MultipartFile.fromFile(path, filename: name),
      }),
      options: Options(sendTimeout: const Duration(minutes: 2)),
    );
    return asJsonMap(res.data)['id'] as String;
  });

  /// An RFQ: client, short summary and the attached customer file. Goes to
  /// the branches only (the server never adds brokers to it).
  Future<CreatedEnquiry> createRfq({
    required String idempotencyKey,
    required String clientId,
    required List<String> attachmentFileIds,
    String? summary,
  }) => guardApi(() async {
    final res = await dio.post<dynamic>(
      '/enquiries',
      options: Options(headers: {'Idempotency-Key': idempotencyKey}),
      data: {
        'type': 'RFQ',
        'duration': 'IMMEDIATE',
        'clientId': clientId,
        'lines': const <Object>[],
        'attachmentFileIds': attachmentFileIds,
        if (summary != null && summary.trim().isNotEmpty)
          'remarks': summary.trim(),
      },
    );
    final j = asJsonMap(res.data);
    return CreatedEnquiry(
      id: j['id'] as String,
      number: asString(j['number']) ?? '',
      version: (j['version'] as num?)?.toInt(),
    );
  });

  Future<List<PickOption>> searchClients(String q) => guardApi(() async {
    final res = await dio.get<dynamic>(
      '/clients',
      queryParameters: {
        if (q.trim().isNotEmpty) 'q': q.trim(),
        'isActive': true,
        'pageSize': 30,
      },
    );
    return [
      for (final c in asJsonList(res.data))
        PickOption(id: c['id'] as String, label: asString(c['name']) ?? ''),
    ];
  });

  /// Typo-tolerant search over names, aliases (Hindi too) and PIN.
  Future<List<PickOption>> searchLocations(String q) => guardApi(() async {
    final res = await dio.get<dynamic>(
      '/lookups/locations',
      queryParameters: {
        if (q.trim().isNotEmpty) 'q': q.trim(),
        'isActive': true,
        'pageSize': 30,
      },
    );
    return [
      for (final c in asJsonList(res.data))
        PickOption(
          id: c['id'] as String,
          label: asString(c['name']) ?? '',
          subtitle: [
            asString(c['matchedAlias']),
            asString(c['state']),
          ].whereType<String>().join(', '),
        ),
    ];
  });

  Future<List<PickOption>> vehicleTypes(String q) => guardApi(() async {
    final res = await dio.get<dynamic>(
      '/lookups/vehicle-types',
      queryParameters: {
        if (q.trim().isNotEmpty) 'q': q.trim(),
        'isActive': true,
        'pageSize': 100,
      },
    );
    return [
      for (final c in asJsonList(res.data))
        PickOption(id: c['id'] as String, label: asString(c['name']) ?? ''),
    ];
  });

  /// The route between two locations; created when it does not exist yet
  /// (`POST /routes/resolve`, allowed for `enquiries.create`).
  Future<String> resolveRoute(String originId, String destinationId) =>
      guardApi(() async {
        final res = await dio.post<dynamic>(
          '/routes/resolve',
          data: {'originId': originId, 'destinationId': destinationId},
        );
        return asJsonMap(res.data)['id'] as String;
      });

  /// `POST /enquiries`. [idempotencyKey] is generated once per form so a
  /// retry after a lost response returns the same enquiry.
  Future<CreatedEnquiry> create({
    required String idempotencyKey,
    required String clientId,
    required String routeId,
    required String vehicleTypeId,
    required int qty,
    required DateTime loadingAt,
    String? remarks,
  }) => guardApi(() async {
    final res = await dio.post<dynamic>(
      '/enquiries',
      options: Options(headers: {'Idempotency-Key': idempotencyKey}),
      data: {
        'type': qty > 1 ? 'MULTIPLE' : 'SINGLE',
        'clientId': clientId,
        'lines': [
          {
            'routeId': routeId,
            'vehicleTypeId': vehicleTypeId,
            'qty': qty,
            'loadingAt': loadingAt.toUtc().toIso8601String(),
          },
        ],
        if (remarks != null && remarks.trim().isNotEmpty)
          'remarks': remarks.trim(),
      },
    );
    final j = asJsonMap(res.data);
    return CreatedEnquiry(
      id: j['id'] as String,
      number: asString(j['number']) ?? '',
      version: (j['version'] as num?)?.toInt(),
    );
  });

  /// `POST /enquiries/:id/post`. [confirm] lists the warnings (the `warnings`
  /// of the CONFIRMATION_REQUIRED problem) the user agreed to.
  ///
  /// [duplicateReason] is the user's own reason for posting despite a similar
  /// open enquiry; the server refuses a DUPLICATE confirmation without it.
  Future<void> post(
    String id, {
    int? version,
    List<String> confirm = const [],
    String? duplicateReason,
  }) => guardApi(() async {
    await dio.post<dynamic>(
      '/enquiries/$id/post',
      data: {
        'version': ?version,
        if (confirm.isNotEmpty) 'confirm': confirm,
        if (duplicateReason != null && duplicateReason.trim().isNotEmpty)
          'duplicateReason': duplicateReason.trim(),
      },
    );
  });
}

/// One similar open enquiry named in a CONFIRMATION_REQUIRED answer.
class DuplicateInfo {
  const DuplicateInfo({
    required this.number,
    required this.status,
    required this.owner,
  });

  final String number;
  final String status;
  final String owner;
}

/// The similar enquiries of a duplicate warning, with the number of ones the
/// user may not open (other branches).
({List<DuplicateInfo> items, int hidden}) duplicatesOf(Failure f) {
  final raw = f.params['duplicateItems'];
  final items = <DuplicateInfo>[
    if (raw is List)
      for (final d in raw)
        if (d is Map)
          DuplicateInfo(
            number: d['number']?.toString() ?? '',
            status: (d['status']?.toString() ?? '').toLowerCase(),
            owner: d['owner']?.toString() ?? '',
          ),
  ];
  if (items.isEmpty) {
    for (final n in f.paramList('duplicates')) {
      items.add(DuplicateInfo(number: n, status: '', owner: ''));
    }
  }
  final hidden = f.params['duplicatesHidden'];
  return (items: items, hidden: hidden is num ? hidden.toInt() : 0);
}

/// True when posting stopped to ask the user to confirm (similar enquiry).
bool needsConfirmation(Failure f) => f.code == 'CONFIRMATION_REQUIRED';
