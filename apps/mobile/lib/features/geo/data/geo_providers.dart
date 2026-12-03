import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/features/geo/data/pin_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final pinRepositoryProvider = Provider<PinRepository>(
  (ref) => PinRepository(
    dio: ref.watch(dioProvider),
    db: ref.watch(databaseProvider),
  ),
);
