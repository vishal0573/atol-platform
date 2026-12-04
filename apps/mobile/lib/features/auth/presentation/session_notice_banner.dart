import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Tells the user why they are back at login: logged out from another
/// phone (ATOL-211) or the session ended. Icon + colour + text.
class SessionNoticeBanner extends ConsumerWidget {
  const SessionNoticeBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final notice = ref.watch(sessionControllerProvider.select((s) => s.notice));
    if (notice == SessionNotice.none) return const SizedBox.shrink();
    final l = AppLocalizations.of(context);
    final text = switch (notice) {
      SessionNotice.deviceRevoked => l.err_device_revoked,
      SessionNotice.biometricFailed => l.bio_failed_notice,
      SessionNotice.biometricChanged => l.bio_changed_notice,
      SessionNotice.none || SessionNotice.expired => l.err_token_expired,
    };
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Semantics(
        liveRegion: true,
        label: text,
        excludeSemantics: true,
        child: Container(
          constraints: const BoxConstraints(minHeight: 48),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: AtolColors.warningTint,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: AtolColors.warning, width: 1.5),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(Icons.phonelink_erase, color: AtolColors.warningText),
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
      ),
    );
  }
}
