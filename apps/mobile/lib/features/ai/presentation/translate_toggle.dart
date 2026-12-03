import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/features/ai/data/translate_repository.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// A message with a Hindi / English translate toggle (ATOL-514, US-M19-03).
/// The original text always stays on screen; the translation appears beneath
/// it and can be hidden again. When AI is switched off or fails, a calm note
/// and a retry button replace it; the message itself is never affected.
class TranslatableText extends ConsumerStatefulWidget {
  const TranslatableText({required this.text, this.style, super.key});

  final String text;
  final TextStyle? style;

  @override
  ConsumerState<TranslatableText> createState() => _TranslatableTextState();
}

class _TranslatableTextState extends ConsumerState<TranslatableText> {
  String? _translation;
  bool _shown = false;
  bool _busy = false;
  Failure? _failure;

  Future<void> _toggle() async {
    if (_busy) return;
    if (_translation != null) {
      setState(() => _shown = !_shown);
      return;
    }
    setState(() {
      _busy = true;
      _failure = null;
    });
    try {
      final to = looksHindi(widget.text) ? 'en' : 'hi';
      final t = await ref
          .read(translateRepositoryProvider)
          .translate(widget.text, to: to);
      if (!mounted) return;
      setState(() {
        _translation = t;
        _shown = t.isNotEmpty;
        _busy = false;
      });
    } on Object catch (e) {
      if (!mounted) return;
      setState(() {
        _failure = failureFrom(e);
        _busy = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final toEnglish = looksHindi(widget.text);
    final label = _shown
        ? l.translate_hide
        : (toEnglish ? l.translate_to_english : l.translate_to_hindi);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SelectableText(widget.text, style: widget.style ?? t.bodyLarge),
        if (_shown && _translation != null)
          Container(
            width: double.infinity,
            margin: const EdgeInsets.only(top: 8),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AtolColors.blue50,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AtolColors.blue200),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Icon(
                      Icons.translate,
                      size: 20,
                      color: AtolColors.blue,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        l.translate_suggestion,
                        style: t.labelMedium?.copyWith(
                          color: AtolColors.textSecondary,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                SelectableText(_translation!, style: t.bodyLarge),
              ],
            ),
          ),
        if (_failure != null)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(
                  Icons.info_outline,
                  size: 20,
                  color: AtolColors.warningText,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Semantics(
                    liveRegion: true,
                    child: Text(
                      failureMessage(l, _failure!),
                      style: t.bodyMedium?.copyWith(
                        color: AtolColors.warningText,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: TextButton.icon(
            style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
            onPressed: _busy ? null : _toggle,
            icon: _busy
                ? const SizedBox.square(
                    dimension: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.translate),
            label: Text(_failure != null ? l.common_retry : label),
          ),
        ),
      ],
    );
  }
}
