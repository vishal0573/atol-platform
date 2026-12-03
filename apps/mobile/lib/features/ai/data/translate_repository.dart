import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/api_support.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// True when the text is mostly Devanagari (Hindi): it is translated to
/// English; anything else goes to Hindi.
bool looksHindi(String text) {
  var deva = 0;
  var latin = 0;
  for (final r in text.runes) {
    if (r >= 0x0900 && r <= 0x097F) {
      deva++;
    } else if ((r >= 0x41 && r <= 0x5A) || (r >= 0x61 && r <= 0x7A)) {
      latin++;
    }
  }
  return deva > latin;
}

/// `POST /ai/translate` (ATOL-514). A suggestion only: the original is
/// always kept next to it. Throws `AI_DISABLED`, `AI_BUDGET_EXHAUSTED`,
/// `PROVIDER_UNAVAILABLE`, `LANGUAGE_NOT_SUPPORTED` as typed failures.
class TranslateRepository {
  TranslateRepository(this.dio);

  final Dio dio;

  Future<String> translate(String text, {required String to}) =>
      guardApi(() async {
        final res = await dio.post<dynamic>(
          '/ai/translate',
          data: {'text': text, 'to': to},
        );
        return asString(asJsonMap(res.data)['translation']) ?? '';
      });
}

final translateRepositoryProvider = Provider<TranslateRepository>(
  (ref) => TranslateRepository(ref.watch(dioProvider)),
);
