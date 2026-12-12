import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/features/history/domain/history_models.dart';
import 'package:dio/dio.dart';

/// Change history of one record (vendor, client, enquiry, placement, quote,
/// task). The server hides records outside my scope (404) and masks values I
/// may not see. Needs a connection; there is nothing to write.
class HistoryRepository {
  HistoryRepository({required this.dio});

  final Dio dio;

  Future<HistoryPage> page(String entity, String id, {String? cursor}) =>
      guardApi(() async {
        final res = await dio.get<dynamic>(
          '/audit/records/$entity/$id',
          queryParameters: {'limit': 30, 'cursor': ?cursor},
        );
        final body = res.data;
        return HistoryPage(
          items: asJsonList(body).map(HistoryEntry.fromJson).toList(),
          next: body is Map
              ? asString((body['meta'] as Map?)?['nextCursor'])
              : null,
        );
      });
}
