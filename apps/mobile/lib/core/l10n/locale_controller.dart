import 'package:atol_mobile/core/config/providers.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Active UI language. Changing it rebuilds the app instantly and persists
/// the choice in shared_preferences.
class LocaleController extends Notifier<Locale> {
  static const prefsKey = 'language';
  static const supported = [Locale('en'), Locale('hi')];

  @override
  Locale build() {
    final saved = ref.watch(sharedPreferencesProvider).getString(prefsKey);
    final code =
        saved ?? ref.watch(flavorConfigProvider).flavor.defaultLanguage;
    return Locale(code == 'hi' ? 'hi' : 'en');
  }

  Future<void> setLanguage(String languageCode) async {
    state = Locale(languageCode);
    await ref.read(sharedPreferencesProvider).setString(prefsKey, languageCode);
  }
}

final localeProvider = NotifierProvider<LocaleController, Locale>(
  LocaleController.new,
);
