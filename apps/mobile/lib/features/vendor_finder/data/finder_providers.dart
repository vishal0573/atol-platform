import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/features/vendor_finder/data/finder_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final finderRepositoryProvider = Provider<FinderRepository>(
  (ref) => FinderRepository(ref.watch(dioProvider)),
);
