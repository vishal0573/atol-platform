import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/features/quotes/domain/quote_models.dart';
import 'package:dio/dio.dart';
import 'package:uuid/uuid.dart';

/// Quotes: the partner's own (submit, edit, withdraw, decline) and the staff
/// assisted entry. Writes go through the outbox, so they are saved on the
/// phone first and show "Not sent" until they arrive. `clientRequestId` is
/// created once per form and stored in the queued body, so a replay after a
/// lost answer never makes a second quote.
class QuotesRepository {
  QuotesRepository({
    required this.dio,
    required this.cache,
    required this.submitter,
    Uuid? uuid,
  }) : _uuid = uuid ?? const Uuid();

  final Dio dio;
  final JsonCacheStore cache;
  final OutboxSubmitter submitter;
  final Uuid _uuid;

  static const submitPath = '/vendor/quotes';
  static const declinePath = '/vendor/quotes/decline';
  static const assistedPath = '/quotes/assisted';
  static String updatePath(String id) => '/vendor/quotes/$id';
  static String withdrawPath(String id) => '/vendor/quotes/$id/withdraw';

  static const myQuotesKey = 'vendor_quotes:mine';
  static String contextKey(String kind, String id) =>
      'vendor_quote_ctx:$kind:$id';

  /// A fresh id for one form; keep it while the form is open.
  String newClientRequestId() => _uuid.v4();

  Future<Cached<List<MyQuote>>> myQuotes() => cache.fetch(
    key: myQuotesKey,
    load: () => guardApi(
      () => fetchAllPages(
        (page) async => (await dio.get<dynamic>(
          '/vendor/quotes',
          queryParameters: {'page': page, 'pageSize': 100},
        )).data,
      ),
    ),
    parse: (j) => asJsonList(j).map(MyQuote.fromJson).toList(),
  );

  Future<Cached<QuoteContext>> contextFor(String kind, String id) =>
      cache.fetch(
        key: contextKey(kind, id),
        load: () => guardApi(
          () async =>
              (await dio.get<dynamic>('/vendor/quotes/for/$kind/$id')).data,
        ),
        parse: (j) => QuoteContext.fromJson(asJsonMap(j)),
      );

  Map<String, dynamic> _target(String kind, String id) =>
      kind == 'enquiry' ? {'enquiryId': id} : {'placementId': id};

  Future<void> _dropFailed(String path) async {
    final outbox = submitter.outbox;
    for (final e in await outbox.failed()) {
      if (e.path == path) await outbox.discard(e.id);
    }
  }

  Future<SubmitResult> submit({
    required String kind,
    required String id,
    required QuoteDraft draft,
    required String clientRequestId,
  }) async {
    await _dropFailed(submitPath);
    return await submitter.submit(
      method: 'POST',
      path: submitPath,
      body: {
        ..._target(kind, id),
        if (draft.enquiryLineId != null) 'enquiryLineId': draft.enquiryLineId,
        ...draft.toBody(),
        'clientRequestId': clientRequestId,
      },
    );
  }

  Future<SubmitResult> decline({
    required String kind,
    required String id,
    required String clientRequestId,
    String? enquiryLineId,
    String? reason,
  }) async {
    await _dropFailed(declinePath);
    return await submitter.submit(
      method: 'POST',
      path: declinePath,
      body: {
        ..._target(kind, id),
        'enquiryLineId': ?enquiryLineId,
        if (reason != null && reason.isNotEmpty) 'reason': reason,
        'clientRequestId': clientRequestId,
      },
    );
  }

  /// Edit my live quote. [revisionNo] is the revision the person saw; the
  /// server answers VERSION_CONFLICT when someone changed it since.
  Future<SubmitResult> update({
    required String quoteId,
    required QuoteDraft draft,
    required int revisionNo,
  }) async {
    final path = updatePath(quoteId);
    await _dropFailed(path);
    return await submitter.submit(
      method: 'PATCH',
      path: path,
      body: {...draft.toBody(), 'revisionNo': revisionNo},
    );
  }

  Future<SubmitResult> withdraw(String quoteId, {String? reason}) async {
    final path = withdrawPath(quoteId);
    await _dropFailed(path);
    return await submitter.submit(
      method: 'POST',
      path: path,
      body: {if (reason != null && reason.isNotEmpty) 'reason': reason},
    );
  }

  /// Staff: a rate taken on the phone or read from a WhatsApp reply.
  Future<SubmitResult> assisted({
    required String kind,
    required String id,
    required String vendorId,
    required String source,
    required QuoteDraft draft,
    required String clientRequestId,
    String? note,
  }) async {
    await _dropFailed(assistedPath);
    return await submitter.submit(
      method: 'POST',
      path: assistedPath,
      body: {
        ..._target(kind, id),
        if (draft.enquiryLineId != null) 'enquiryLineId': draft.enquiryLineId,
        'vendorId': vendorId,
        'source': source,
        ...draft.toBody(),
        if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
        'clientRequestId': clientRequestId,
      },
    );
  }

  /// Vendors listed on a requirement (the people ATOL can enter a rate for).
  Future<List<RecipientVendor>> recipients(String kind, String id) =>
      guardApi(() async {
        final path = kind == 'enquiry' ? 'enquiries' : 'placements';
        final res = await dio.get<dynamic>('/$path/$id/recipients');
        return [
          for (final r in asJsonList(res.data))
            if ((r['kind'] as String?) == 'VENDOR' &&
                r['vendor'] is Map &&
                r['vendorId'] != null)
              RecipientVendor(
                vendorId: r['vendorId'] as String,
                firm: asString((r['vendor'] as Map)['firm']) ?? '',
                type: asString((r['vendor'] as Map)['type']),
              ),
        ];
      });
}
