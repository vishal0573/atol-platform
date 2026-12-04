import 'dart:async';

import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/profile/application/me_providers.dart';
import 'package:atol_mobile/features/users/data/users_providers.dart';
import 'package:atol_mobile/features/users/domain/user_models.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Users (administrators only): search people and partners, open one to
/// deactivate, log out a device or reset access. The menu is hidden for
/// everyone else and this screen refuses them too; the server checks again.
class UsersScreen extends ConsumerStatefulWidget {
  const UsersScreen({super.key});

  @override
  ConsumerState<UsersScreen> createState() => _UsersScreenState();
}

class _UsersScreenState extends ConsumerState<UsersScreen> {
  final _search = TextEditingController();
  Timer? _debounce;
  String _query = '';

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  void _onChanged(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () {
      if (mounted) setState(() => _query = v.trim());
    });
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final me = ref.watch(meProvider);
    final isAdmin = me.value?.isAdmin ?? false;
    if (me.hasValue && !isAdmin) {
      return Scaffold(
        appBar: AtolAppBar(title: l.usr_title),
        body: const ForbiddenView(),
      );
    }
    final list = ref.watch(userSearchProvider(_query));
    return Scaffold(
      appBar: AtolAppBar(title: l.usr_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: TextField(
              key: const Key('userSearch'),
              controller: _search,
              onChanged: _onChanged,
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                labelText: l.usr_search_label,
                prefixIcon: const Icon(Icons.search),
              ),
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () async {
                ref.invalidate(userSearchProvider(_query));
                try {
                  await ref.read(userSearchProvider(_query).future);
                } on Object {
                  // The list shows its own error state.
                }
              },
              child: list.when(
                loading: () =>
                    const SingleChildScrollView(child: SkeletonList()),
                error: (e, _) => LayoutBuilder(
                  builder: (context, c) => SingleChildScrollView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    child: SizedBox(
                      height: c.maxHeight,
                      child: failureFrom(e) is ForbiddenFailure
                          ? const ForbiddenView()
                          : ErrorView(
                              failure: failureFrom(e),
                              onRetry: () =>
                                  ref.invalidate(userSearchProvider(_query)),
                            ),
                    ),
                  ),
                ),
                data: (users) => UsersList(
                  users: users,
                  onOpen: (u) => context.push(Routes.userDetail, extra: u),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Body of the list (also pumped directly in tests).
class UsersList extends StatelessWidget {
  const UsersList({required this.users, required this.onOpen, super.key});

  final List<ManagedUser> users;
  final void Function(ManagedUser) onOpen;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    if (users.isEmpty) {
      return LayoutBuilder(
        builder: (context, c) => SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          child: SizedBox(
            height: c.maxHeight,
            child: EmptyView(
              title: l.usr_empty_title,
              body: l.usr_empty_body,
              icon: Icons.group_off,
            ),
          ),
        ),
      );
    }
    return ListView.separated(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(16),
      itemCount: users.length,
      separatorBuilder: (_, _) => const SizedBox(height: 12),
      itemBuilder: (context, i) =>
          UserCard(user: users[i], onTap: () => onOpen(users[i])),
    );
  }
}

class UserStatusChip extends StatelessWidget {
  const UserStatusChip({required this.active, super.key});

  final bool active;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final color = active ? AtolColors.success : AtolColors.neutral;
    final label = active ? l.usr_status_active : l.usr_status_inactive;
    return Semantics(
      label: label,
      excludeSemantics: true,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: active ? AtolColors.successTint : AtolColors.neutralTint,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: color),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              active ? Icons.check_circle : Icons.block,
              size: 18,
              color: color,
            ),
            const SizedBox(width: 6),
            Text(
              label,
              style: Theme.of(
                context,
              ).textTheme.labelMedium?.copyWith(color: color),
            ),
          ],
        ),
      ),
    );
  }
}

class UserCard extends StatelessWidget {
  const UserCard({required this.user, required this.onTap, super.key});

  final ManagedUser user;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final sub = [
      if (user.isPartner) l.usr_partner else ...user.roles,
      if (user.mobile != null) user.mobile!,
    ].join(' - ');
    return Card(
      margin: EdgeInsets.zero,
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 72),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                Icon(
                  user.isPartner ? Icons.local_shipping : Icons.badge_outlined,
                  size: 28,
                  color: AtolColors.neutral,
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(user.name, style: t.titleMedium),
                      if (sub.isNotEmpty)
                        Text(
                          sub,
                          style: t.bodyMedium?.copyWith(
                            color: AtolColors.textSecondary,
                          ),
                        ),
                      const SizedBox(height: 8),
                      UserStatusChip(active: user.active),
                    ],
                  ),
                ),
                const Icon(Icons.chevron_right),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
