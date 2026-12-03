import 'dart:async';

import 'package:atol_mobile/core/l10n/locale_controller.dart';
import 'package:atol_mobile/features/profile/application/language_sync.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Two large buttons, each label in its own script. Rebuilds the app at once.
class LanguageSwitch extends ConsumerWidget {
  const LanguageSwitch({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final current = ref.watch(localeProvider).languageCode;
    final l = AppLocalizations.of(context);
    return Semantics(
      container: true,
      label: l.common_language,
      child: SegmentedButton<String>(
        showSelectedIcon: false,
        style: const ButtonStyle(
          minimumSize: WidgetStatePropertyAll(Size(48, 48)),
        ),
        segments: [
          ButtonSegment(value: 'en', label: Text(l.lang_english)),
          ButtonSegment(value: 'hi', label: Text(l.lang_hindi)),
        ],
        selected: {current},
        onSelectionChanged: (s) {
          final code = s.first;
          unawaited(ref.read(localeProvider.notifier).setLanguage(code));
          // Also tell the server (outbox: works offline); no-op when signed out.
          unawaited(ref.read(languageSyncProvider).push(code));
        },
      ),
    );
  }
}
