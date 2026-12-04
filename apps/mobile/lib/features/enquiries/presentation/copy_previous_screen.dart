import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/cached_async_view.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/enquiries/data/enquiry_providers.dart';
import 'package:atol_mobile/features/enquiries/domain/enquiry_template.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Opens the "Copy previous" list and returns the enquiry the user picked.
Future<EnquiryTemplate?> pickPreviousEnquiry(BuildContext context) =>
    Navigator.of(context).push<EnquiryTemplate>(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => const CopyPreviousScreen(),
      ),
    );

/// The caller's recent enquiries; tapping one prefills the Post form with
/// everything except the date (US-M21-07.2). Works offline from the last
/// saved list; loading, empty and error (with retry) states are shown.
class CopyPreviousScreen extends ConsumerWidget {
  const CopyPreviousScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      appBar: AtolAppBar(title: l.enq_copy_title),
      body: CachedAsyncView<List<EnquiryTemplate>>(
        value: ref.watch(copyPreviousProvider),
        onRefresh: () async => ref.invalidate(copyPreviousProvider),
        builder: (context, items) {
          if (items.isEmpty) {
            return Padding(
              padding: const EdgeInsets.only(top: 48),
              child: EmptyView(
                title: l.enq_copy_empty,
                body: l.enq_copy_empty_body,
                icon: Icons.copy_all,
              ),
            );
          }
          return Column(
            children: [for (final t in items) _TemplateTile(template: t)],
          );
        },
      ),
    );
  }
}

class _TemplateTile extends StatelessWidget {
  const _TemplateTile({required this.template});

  final EnquiryTemplate template;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final route = [
      template.from?.label,
      template.to?.label,
    ].whereType<String>().join(' -> ');
    final detail = [
      if (route.isNotEmpty) route,
      if (template.vehicleType != null)
        '${template.qty} x ${template.vehicleType!.label}',
    ].join('\n');
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: () => Navigator.of(context).pop(template),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 56),
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const ExcludeSemantics(
                  child: Icon(
                    Icons.content_copy,
                    color: AtolColors.textSecondary,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(template.client.label, style: t.titleMedium),
                      Text(
                        template.number,
                        style: t.bodySmall?.copyWith(
                          color: AtolColors.textSecondary,
                        ),
                      ),
                      if (detail.isNotEmpty) Text(detail, style: t.bodyMedium),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
