import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Banner shown while the device has no connection.
class OfflineBanner extends ConsumerWidget {
  const OfflineBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final offline = ref.watch(offlineProvider).value ?? false;
    if (!offline) return const SizedBox.shrink();
    return const OfflineBannerView();
  }
}

/// Presentational part (also used directly in tests).
class OfflineBannerView extends StatelessWidget {
  const OfflineBannerView({super.key});

  @override
  Widget build(BuildContext context) {
    final text = AppLocalizations.of(context).state_offline_banner;
    return Semantics(
      liveRegion: true,
      label: text,
      excludeSemantics: true,
      child: Container(
        width: double.infinity,
        constraints: const BoxConstraints(minHeight: 48),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        color: AtolColors.warningTint,
        child: Row(
          children: [
            const Icon(Icons.cloud_off, color: AtolColors.warningText),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                text,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: AtolColors.warningText,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
