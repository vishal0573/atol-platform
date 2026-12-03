import 'package:atol_mobile/core/config/app_config_cache.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/features/profile/application/me_providers.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Blocking screen shown when the API answered 426 or the last known
/// minimum version is above this build (ATOL-222). No way past it except
/// updating; "check again" re-asks the server after the user has updated.
class UpgradeRequiredScreen extends ConsumerStatefulWidget {
  const UpgradeRequiredScreen({required this.info, super.key});

  final UpgradeInfo info;

  @override
  ConsumerState<UpgradeRequiredScreen> createState() => _State();
}

class _State extends ConsumerState<UpgradeRequiredScreen> {
  bool _checking = false;
  String? _message;

  Future<void> _check() async {
    if (_checking) return;
    final l = AppLocalizations.of(context);
    setState(() {
      _checking = true;
      _message = null;
    });
    final notifier = ref.read(upgradeRequiredProvider.notifier);
    final version = ref.read(appVersionProvider);
    try {
      final me = await ref.read(meRepositoryProvider).fetchMe();
      final min = me.minAppVersion[ref.read(flavorConfigProvider).flavor.key];
      if (isVersionAllowed(version, min)) {
        if (min != null) {
          await ref.read(appConfigCacheProvider).saveMinVersion(min);
        }
        notifier.clear();
        ref.invalidate(meProvider);
        return;
      }
      if (mounted) setState(() => _message = l.upgrade_still_old);
    } on Failure catch (f) {
      // A 426 re-marks the state itself; show why the check failed.
      if (mounted) setState(() => _message = failureMessage(l, f));
    } finally {
      if (mounted) setState(() => _checking = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final version = ref.watch(appVersionProvider);
    final min = widget.info.minVersion;
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const ExcludeSemantics(
                    child: Icon(
                      Icons.system_update,
                      size: 72,
                      color: AtolColors.warning,
                    ),
                  ),
                  const SizedBox(height: 16),
                  Semantics(
                    container: true,
                    liveRegion: true,
                    child: Column(
                      children: [
                        Text(
                          l.state_upgrade_title,
                          style: t.titleLarge,
                          textAlign: TextAlign.center,
                        ),
                        const SizedBox(height: 8),
                        Text(
                          l.state_upgrade_body,
                          style: t.bodyMedium,
                          textAlign: TextAlign.center,
                        ),
                        const SizedBox(height: 16),
                        if (min != null)
                          Text(
                            l.upgrade_required_version(min),
                            style: t.bodyLarge,
                            textAlign: TextAlign.center,
                          ),
                        Text(
                          l.upgrade_current_version(version),
                          style: t.bodyLarge,
                          textAlign: TextAlign.center,
                        ),
                      ],
                    ),
                  ),
                  if (_message != null) ...[
                    const SizedBox(height: 16),
                    Semantics(
                      liveRegion: true,
                      child: Text(
                        _message!,
                        style: t.bodyMedium?.copyWith(color: AtolColors.danger),
                        textAlign: TextAlign.center,
                      ),
                    ),
                  ],
                  const SizedBox(height: 24),
                  BigButton(
                    label: l.upgrade_check_again,
                    icon: Icons.refresh,
                    loading: _checking,
                    onPressed: _check,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
