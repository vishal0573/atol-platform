import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/profile/application/me_providers.dart';
import 'package:atol_mobile/features/profile/domain/models.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Active devices with remote logout of the other ones (ATOL-211).
/// The logged-out phone is signed out on its next request (the API answers
/// 401 `DEVICE_REVOKED`; see `AuthInterceptor`).
class DevicesScreen extends ConsumerStatefulWidget {
  const DevicesScreen({super.key});

  @override
  ConsumerState<DevicesScreen> createState() => _DevicesScreenState();
}

class _DevicesScreenState extends ConsumerState<DevicesScreen> {
  /// Rows with a logout in flight (double-submit protection).
  final _busy = <String>{};

  Future<void> _logout(DeviceInfo d) async {
    if (_busy.contains(d.id)) return;
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final name = d.name ?? l.devices_unnamed;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l.devices_logout_title(name)),
        content: Text(l.devices_logout_body),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(l.common_cancel),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(l.devices_logout),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _busy.add(d.id));
    try {
      await ref.read(meRepositoryProvider).logoutDevice(d.id);
      ref.invalidate(devicesProvider);
      messenger.showSnackBar(SnackBar(content: Text(l.devices_logout_done)));
    } on Failure catch (f) {
      // Already gone (404) just refreshes the list.
      if (f.code == 'NOT_FOUND') ref.invalidate(devicesProvider);
      messenger.showSnackBar(SnackBar(content: Text(failureMessage(l, f))));
    } finally {
      if (mounted) setState(() => _busy.remove(d.id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final devices = ref.watch(devicesProvider);
    return Scaffold(
      appBar: AtolAppBar(title: l.devices_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: devices.when(
              loading: () => const SingleChildScrollView(child: SkeletonList()),
              error: (e, _) {
                final f = failureFrom(e);
                return f is ForbiddenFailure
                    ? const ForbiddenView()
                    : ErrorView(
                        failure: f,
                        onRetry: () => ref.invalidate(devicesProvider),
                      );
              },
              data: (list) => list.isEmpty
                  ? EmptyView(
                      title: l.state_empty_title,
                      icon: Icons.phone_android,
                    )
                  : RefreshIndicator(
                      onRefresh: () async {
                        ref.invalidate(devicesProvider);
                        await ref
                            .read(devicesProvider.future)
                            .catchError((_) => list);
                      },
                      child: ListView.separated(
                        physics: const AlwaysScrollableScrollPhysics(),
                        padding: const EdgeInsets.all(16),
                        itemCount: list.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 12),
                        itemBuilder: (_, i) => DeviceCard(
                          device: list[i],
                          busy: _busy.contains(list[i].id),
                          onLogout: () => _logout(list[i]),
                        ),
                      ),
                    ),
            ),
          ),
        ],
      ),
    );
  }
}

/// One device: name, "This phone" marker (icon + colour + text), app version,
/// last used time and a logout button for the other phones.
class DeviceCard extends StatelessWidget {
  const DeviceCard({
    required this.device,
    required this.onLogout,
    this.busy = false,
    super.key,
  });

  final DeviceInfo device;
  final bool busy;
  final VoidCallback onLogout;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final last = device.lastSeenAt;
    final details = [
      if (device.appVersion != null) l.devices_app_version(device.appVersion!),
      if (last != null)
        l.devices_last_used(
          '${AtolDates.date(last)}, ${AtolDates.timeOf(context, last)}',
        ),
    ];
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const ExcludeSemantics(
                  child: Icon(
                    Icons.phone_android,
                    size: 32,
                    color: AtolColors.blue,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        device.name ?? l.devices_unnamed,
                        style: t.titleMedium,
                      ),
                      for (final line in details)
                        Text(
                          line,
                          style: t.bodyMedium?.copyWith(
                            color: AtolColors.textSecondary,
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            if (device.current)
              Semantics(
                label: l.devices_this,
                excludeSemantics: true,
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 8,
                  ),
                  decoration: BoxDecoration(
                    color: AtolColors.successTint,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: AtolColors.success),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(
                        Icons.check_circle,
                        size: 20,
                        color: AtolColors.success,
                      ),
                      const SizedBox(width: 6),
                      Flexible(
                        child: Text(
                          l.devices_this,
                          style: t.labelLarge?.copyWith(
                            color: AtolColors.success,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              )
            else
              BigButton(
                label: l.devices_logout,
                icon: Icons.logout,
                outlined: true,
                loading: busy,
                onPressed: onLogout,
              ),
          ],
        ),
      ),
    );
  }
}
