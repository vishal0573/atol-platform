import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/quotes/data/quotes_repository.dart';
import 'package:atol_mobile/features/quotes/domain/quote_models.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final quotesRepositoryProvider = Provider<QuotesRepository>(
  (ref) => QuotesRepository(
    dio: ref.watch(dioProvider),
    cache: ref.watch(jsonCacheProvider),
    submitter: ref.watch(outboxSubmitterProvider),
  ),
);

final FutureProvider<Cached<List<MyQuote>>> myQuotesProvider =
    FutureProvider.autoDispose<Cached<List<MyQuote>>>(
      (ref) => ref.watch(quotesRepositoryProvider).myQuotes(),
    );

/// Family key: `kind` is `enquiry` or `placement`.
// ignore: specify_nonobvious_property_types
final quoteContextProvider = FutureProvider.autoDispose
    .family<Cached<QuoteContext>, ({String kind, String id})>(
      (ref, key) =>
          ref.watch(quotesRepositoryProvider).contextFor(key.kind, key.id),
    );

/// Listed vendors of a requirement, for staff assisted entry.
// ignore: specify_nonobvious_property_types
final recipientVendorsProvider = FutureProvider.autoDispose
    .family<List<RecipientVendor>, ({String kind, String id})>(
      (ref, key) =>
          ref.watch(quotesRepositoryProvider).recipients(key.kind, key.id),
    );
