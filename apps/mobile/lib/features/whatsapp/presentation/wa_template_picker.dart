import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/whatsapp/data/wa_providers.dart';
import 'package:atol_mobile/features/whatsapp/domain/wa_models.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Opens the approved-template picker; returns the template and its values.
Future<TemplateChoice?> pickWaTemplate(
  BuildContext context, {
  required String language,
}) => Navigator.of(context).push<TemplateChoice>(
  MaterialPageRoute(
    fullscreenDialog: true,
    builder: (_) => WaTemplatePickerScreen(language: language),
  ),
);

/// The 24-hour window is closed, so only an approved template can be sent
/// (ATOL-428). Pick one, fill in its values, send.
class WaTemplatePickerScreen extends ConsumerStatefulWidget {
  const WaTemplatePickerScreen({required this.language, super.key});

  /// `HI` or `EN`.
  final String language;

  @override
  ConsumerState<WaTemplatePickerScreen> createState() =>
      _WaTemplatePickerScreenState();
}

class _WaTemplatePickerScreenState
    extends ConsumerState<WaTemplatePickerScreen> {
  WaTemplate? _chosen;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final list = ref.watch(waTemplatesProvider(widget.language));
    return Scaffold(
      appBar: AtolAppBar(title: l.wa_template_title),
      body: _chosen != null
          ? TemplateValuesForm(
              template: _chosen!,
              onBack: () => setState(() => _chosen = null),
              onSend: (vars) =>
                  Navigator.pop(context, TemplateChoice(_chosen!, vars)),
            )
          : list.when(
              loading: () => const SingleChildScrollView(child: SkeletonList()),
              error: (e, _) {
                final f = failureFrom(e);
                return _unavailable(f)
                    ? EmptyView(
                        title: l.wa_template_none_title,
                        body: l.wa_template_forbidden_body,
                        icon: Icons.description_outlined,
                      )
                    : ErrorView(
                        failure: f,
                        onRetry: () => ref.invalidate(
                          waTemplatesProvider(widget.language),
                        ),
                      );
              },
              data: (items) => TemplateList(
                items: items,
                onPick: (t) => t.variables.isEmpty
                    ? Navigator.pop(context, TemplateChoice(t, const {}))
                    : setState(() => _chosen = t),
              ),
            ),
    );
  }
}

/// 403 (no permission) and 404 (list not offered by this server) both mean
/// the person has no template to send.
bool _unavailable(Failure f) =>
    f is ForbiddenFailure || (f is ClientFailure && f.status == 404);

/// Approved templates with a preview of the text.
class TemplateList extends StatelessWidget {
  const TemplateList({required this.items, required this.onPick, super.key});

  final List<WaTemplate> items;
  final void Function(WaTemplate) onPick;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(l.wa_template_hint, style: t.bodyLarge),
        const SizedBox(height: 12),
        if (items.isEmpty)
          SizedBox(
            height: 280,
            child: EmptyView(
              title: l.wa_template_none_title,
              body: l.wa_template_none_body,
              icon: Icons.description_outlined,
            ),
          )
        else
          for (final tpl in items)
            Card(
              clipBehavior: Clip.antiAlias,
              margin: const EdgeInsets.only(bottom: 12),
              child: InkWell(
                onTap: () => onPick(tpl),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 48),
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            const Icon(
                              Icons.verified,
                              size: 20,
                              color: AtolColors.success,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(tpl.code, style: t.titleMedium),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(tpl.body, style: t.bodyLarge),
                      ],
                    ),
                  ),
                ),
              ),
            ),
      ],
    );
  }
}

/// Fields for the template's `{{values}}`, with a live preview.
class TemplateValuesForm extends StatefulWidget {
  const TemplateValuesForm({
    required this.template,
    required this.onSend,
    required this.onBack,
    super.key,
  });

  final WaTemplate template;
  final void Function(Map<String, String>) onSend;
  final VoidCallback onBack;

  @override
  State<TemplateValuesForm> createState() => _TemplateValuesFormState();
}

class _TemplateValuesFormState extends State<TemplateValuesForm> {
  final _form = GlobalKey<FormState>();
  late final Map<String, TextEditingController> _c = {
    for (final v in widget.template.variables) v: TextEditingController(),
  };

  @override
  void dispose() {
    for (final c in _c.values) {
      c.dispose();
    }
    super.dispose();
  }

  Map<String, String> get _vars => {
    for (final e in _c.entries) e.key: e.value.text.trim(),
  };

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Form(
      key: _form,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(widget.template.code, style: t.titleLarge),
          const SizedBox(height: 12),
          for (final e in _c.entries) ...[
            TextFormField(
              controller: e.value,
              onChanged: (_) => setState(() {}),
              decoration: InputDecoration(labelText: e.key),
              validator: (v) => (v ?? '').trim().isEmpty
                  ? l.wa_template_value_required
                  : null,
            ),
            const SizedBox(height: 12),
          ],
          Card(
            color: AtolColors.blue50,
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Text(widget.template.render(_vars), style: t.bodyLarge),
            ),
          ),
          const SizedBox(height: 16),
          BigButton(
            label: l.wa_template_send,
            icon: Icons.send,
            onPressed: () {
              if (_form.currentState?.validate() ?? false) {
                widget.onSend(_vars);
              }
            },
          ),
          const SizedBox(height: 12),
          BigButton(
            label: l.common_back,
            icon: Icons.arrow_back,
            outlined: true,
            onPressed: widget.onBack,
          ),
        ],
      ),
    );
  }
}
