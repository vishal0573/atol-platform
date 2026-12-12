import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/features/enquiries/domain/enquiry_draft.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// The unsent Post form, kept on the phone (survives offline and restarts).
class EnquiryDraftStore {
  EnquiryDraftStore(this._prefs);

  static const key = 'enquiry_draft_v1';
  static const keyIdempotency = 'enquiry_draft_key_v1';

  final SharedPreferences _prefs;

  EnquiryDraft? load() => EnquiryDraft.decode(_prefs.getString(key));

  /// One idempotency key per form: a retry after a lost answer or a restart
  /// never creates a second enquiry.
  String? get idempotencyKey => _prefs.getString(keyIdempotency);

  Future<void> save(EnquiryDraft d, {required String idempotencyKey}) async {
    if (d.isEmpty) return await clear();
    await _prefs.setString(key, d.encode());
    await _prefs.setString(keyIdempotency, idempotencyKey);
  }

  Future<void> clear() async {
    await _prefs.remove(key);
    await _prefs.remove(keyIdempotency);
  }
}

final enquiryDraftStoreProvider = Provider<EnquiryDraftStore>(
  (ref) => EnquiryDraftStore(ref.watch(sharedPreferencesProvider)),
);
