import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/errors/failure.dart';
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
      '/locations',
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
      '/vehicle-types',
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

  /// The route between two locations, or null when none is defined (an
  /// enquiry line needs a route id; creating routes is a back-office job).
  Future<String?> findRoute(String originId, String destinationId) =>
      guardApi(() async {
        final res = await dio.get<dynamic>(
          '/routes',
          queryParameters: {
            'originId': originId,
            'destinationId': destinationId,
            'isActive': true,
            'pageSize': 1,
          },
        );
        final list = asJsonList(res.data);
        return list.isEmpty ? null : list.first['id'] as String;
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

  /// `POST /enquiries/:id/post`. [confirmDuplicate] answers the server's
  /// "similar enquiry exists" question after the user said yes.
  Future<void> post(
    String id, {
    int? version,
    bool confirmDuplicate = false,
  }) => guardApi(() async {
    await dio.post<dynamic>(
      '/enquiries/$id/post',
      data: {
        'version': ?version,
        if (confirmDuplicate) ...{
          'confirm': ['DUPLICATE', 'NO_VENDOR_MATCH'],
          'duplicateReason': 'Confirmed on the phone',
        },
      },
    );
  });
}

/// True when posting stopped to ask the user to confirm (similar enquiry).
bool needsConfirmation(Failure f) => f.code == 'CONFIRMATION_REQUIRED';
