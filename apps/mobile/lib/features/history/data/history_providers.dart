import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/features/history/data/history_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final historyRepositoryProvider = Provider<HistoryRepository>(
  (ref) => HistoryRepository(dio: ref.watch(dioProvider)),
);
