import 'package:atol_mobile/core/config/env.dart';
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/launch/contact_launcher.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/info_row.dart';
import 'package:atol_mobile/core/widgets/language_switch.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/auth/domain/validators.dart';
import 'package:atol_mobile/features/auth/presentation/biometric_gate.dart';
import 'package:atol_mobile/features/auth/presentation/confirm_logout.dart';
import 'package:atol_mobile/features/profile/application/me_providers.dart';
import 'package:atol_mobile/features/profile/domain/models.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Own details from `/me` (ATOL-205, T-SET-01 / M-SET-01 / P-PRF-01).
/// Team and Management also see reporting manager, backup, delegate status
/// and the devices link; Partner gets the simple version.
class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final config = ref.watch(flavorConfigProvider);
    final me = ref.watch(meProvider);
    return Scaffold(
      appBar: AtolAppBar(title: l.profile_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: me.when(
              loading: () => const SingleChildScrollView(child: SkeletonList()),
              error: (e, _) {
                final f = failureFrom(e);
                return f is ForbiddenFailure
                    ? const ForbiddenView()
                    : ErrorView(
                        failure: f,
                        onRetry: () => ref.invalidate(meProvider),
                      );
              },
              data: (profile) => RefreshIndicator(
                onRefresh: () async {
                  ref.invalidate(meProvider);
                  await ref.read(meProvider.future).catchError((_) => profile);
                },
                child: _Body(profile: profile, staff: !config.flavor.isPartner),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Opens `<web base>/privacy` in the browser.
Future<void> _openPrivacy(BuildContext context, WidgetRef ref) async {
  final l = AppLocalizations.of(context);
  final messenger = ScaffoldMessenger.of(context);
  final uri = Uri.parse('${Env.webBaseUrl}/privacy');
  final ok = await ref.read(externalLauncherProvider).open(uri);
  if (!ok) {
    messenger.showSnackBar(
      SnackBar(content: Text(l.profile_privacy_open_failed)),
    );
  }
}

class _Body extends ConsumerWidget {
  const _Body({required this.profile, required this.staff});

  final MeProfile profile;
  final bool staff;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final version = ref.watch(appVersionProvider);
    final isPartner = !staff;
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const ExcludeSemantics(
                      child: CircleAvatar(
                        radius: 28,
                        backgroundColor: AtolColors.blue50,
                        child: Icon(
                          Icons.person,
                          size: 32,
                          color: AtolColors.blue,
                        ),
                      ),
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(profile.name, style: t.titleLarge),
                          if (profile.roles.isNotEmpty)
                            Text(
                              profile.roles.join(', '),
                              style: t.bodyMedium?.copyWith(
                                color: AtolColors.textSecondary,
                              ),
                            ),
                        ],
                      ),
                    ),
                  ],
                ),
                const Divider(height: 24),
                if (profile.mobile != null)
                  InfoRow(
                    icon: Icons.phone_outlined,
                    label: l.profile_mobile,
                    value: formatMobile(profile.mobile),
                  ),
                if (profile.email != null)
                  InfoRow(
                    icon: Icons.mail_outline,
                    label: l.profile_email,
                    value: profile.email!,
                  ),
                if (isPartner && profile.vendorFirm != null)
                  InfoRow(
                    icon: Icons.business_outlined,
                    label: l.profile_firm,
                    value: profile.vendorFirm!,
                  ),
                if (profile.designation != null)
                  InfoRow(
                    icon: Icons.badge_outlined,
                    label: l.profile_designation,
                    value: profile.designation!,
                  ),
                if (profile.employeeCode != null)
                  InfoRow(
                    icon: Icons.tag,
                    label: l.profile_employee_code,
                    value: profile.employeeCode!,
                  ),
              ],
            ),
          ),
        ),
        if (staff && profile.employeeId != null) ...[
          const SizedBox(height: 12),
          _TeamCard(profile: profile),
        ],
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(l.common_language, style: t.titleMedium),
                const SizedBox(height: 12),
                const LanguageSwitch(),
              ],
            ),
          ),
        ),
        if (ref.watch(flavorConfigProvider).flavor == Flavor.management) ...[
          const SizedBox(height: 12),
          const Card(
            child: Padding(
              padding: EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              child: BiometricToggleTile(),
            ),
          ),
        ],
        if (staff) ...[
          const SizedBox(height: 12),
          Card(
            clipBehavior: Clip.antiAlias,
            child: ListTile(
              minTileHeight: 64,
              leading: const Icon(Icons.phone_android, color: AtolColors.blue),
              title: Text(l.profile_devices),
              subtitle: Text(l.profile_devices_hint),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => context.push(Routes.devices),
            ),
          ),
        ],
        const SizedBox(height: 12),
        Card(
          clipBehavior: Clip.antiAlias,
          child: ListTile(
            minTileHeight: 64,
            leading: const Icon(
              Icons.privacy_tip_outlined,
              color: AtolColors.blue,
            ),
            title: Text(l.profile_privacy),
            subtitle: Text(l.profile_privacy_hint),
            trailing: const Icon(Icons.open_in_new),
            onTap: () => _openPrivacy(context, ref),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          clipBehavior: Clip.antiAlias,
          child: ListTile(
            minTileHeight: 64,
            leading: const Icon(
              Icons.person_remove_outlined,
              color: AtolColors.danger,
            ),
            title: Text(l.profile_delete_account),
            subtitle: Text(l.profile_delete_account_hint),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.push(Routes.accountDeletion),
          ),
        ),
        const SizedBox(height: 24),
        BigButton(
          label: l.common_logout,
          icon: Icons.logout,
          outlined: true,
          onPressed: () => confirmAndLogout(context, ref),
        ),
        const SizedBox(height: 16),
        Center(
          child: Text(
            l.profile_app_version(version),
            style: t.bodySmall?.copyWith(color: AtolColors.textSecondary),
            textAlign: TextAlign.center,
          ),
        ),
      ],
    );
  }
}

/// Home branch, reporting manager, backup and delegate status, all from `/me`
/// (so they also show from the offline copy).
class _TeamCard extends StatelessWidget {
  const _TeamCard({required this.profile});

  final MeProfile profile;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    String text(String? v) => v ?? l.profile_not_available;
    final d = profile.delegation;
    final delegate = d == null
        ? l.profile_delegate_none
        : (d.covering
              ? l.profile_delegate_covering
              : l.profile_delegate_active)(
            d.name,
            d.to == null ? '-' : AtolDates.date(d.to!),
          );
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            InfoRow(
              icon: Icons.account_tree_outlined,
              label: l.profile_branch,
              value: text(profile.homeBranchName),
            ),
            InfoRow(
              icon: Icons.supervisor_account_outlined,
              label: l.profile_manager,
              value: text(profile.managerName),
            ),
            InfoRow(
              icon: Icons.person_add_alt_outlined,
              label: l.profile_backup,
              value: text(profile.backupName),
            ),
            InfoRow(
              icon: d == null
                  ? Icons.event_available_outlined
                  : Icons.swap_horiz,
              label: l.profile_delegate,
              value: delegate,
            ),
          ],
        ),
      ),
    );
  }
}
