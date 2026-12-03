import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/features/enquiries/data/enquiry_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final enquiryRepositoryProvider = Provider<EnquiryRepository>(
  (ref) => EnquiryRepository(ref.watch(dioProvider)),
);
