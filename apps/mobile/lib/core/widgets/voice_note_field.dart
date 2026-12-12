import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/voice/speech_input.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Joins what was already typed with what was just dictated.
String joinDictation(String base, String heard) {
  final b = base.trimRight();
  final h = heard.trim();
  if (h.isEmpty) return base;
  return b.isEmpty ? h : '$b $h';
}

/// A notes / remarks field with a microphone button (ATOL-531): the person
/// says the note in Hindi or English (the app language) and it is typed into
/// the field for checking and editing. Dictation is added after what is
/// already there. If voice is not available the field works as usual.
class VoiceNoteField extends ConsumerStatefulWidget {
  const VoiceNoteField({
    required this.controller,
    required this.labelText,
    this.enabled = true,
    this.maxLength,
    this.maxLines = 2,
    this.minLines,
    this.validator,
    super.key,
  });

  final TextEditingController controller;
  final String labelText;
  final bool enabled;
  final int? maxLength;
  final int maxLines;
  final int? minLines;
  final String? Function(String?)? validator;

  @override
  ConsumerState<VoiceNoteField> createState() => _VoiceNoteFieldState();
}

class _VoiceNoteFieldState extends ConsumerState<VoiceNoteField> {
  bool _listening = false;
  String? _note;
  bool _noteIsError = false;

  bool get _hindi => Localizations.localeOf(context).languageCode == 'hi';

  Future<void> _toggle() async {
    final speech = ref.read(speechInputProvider);
    final l = AppLocalizations.of(context);
    if (_listening) {
      await speech.stop();
      if (mounted) setState(() => _listening = false);
      return;
    }
    final base = widget.controller.text;
    setState(() {
      _note = null;
      _noteIsError = false;
    });
    final started = await speech.start(
      localeId: _hindi ? 'hi_IN' : 'en_IN',
      onResult: (text, {required isFinal}) {
        if (!mounted) return;
        var joined = joinDictation(base, text);
        final max = widget.maxLength;
        if (max != null && joined.length > max) {
          joined = joined.substring(0, max);
        }
        widget.controller.value = TextEditingValue(
          text: joined,
          selection: TextSelection.collapsed(offset: joined.length),
        );
        if (isFinal) {
          final heard = text.trim().isNotEmpty;
          setState(() {
            _listening = false;
            _noteIsError = !heard;
            _note = heard ? l.note_voice_heard : l.note_voice_not_understood;
          });
        }
      },
      onDone: () {
        if (mounted && _listening) setState(() => _listening = false);
      },
    );
    if (!mounted) return;
    setState(() {
      _listening = started;
      if (!started) {
        _noteIsError = true;
        _note = speech.permissionDenied
            ? l.voice_mic_blocked
            : l.note_voice_unavailable;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: TextFormField(
                controller: widget.controller,
                enabled: widget.enabled,
                maxLength: widget.maxLength,
                maxLines: widget.maxLines,
                minLines: widget.minLines,
                validator: widget.validator,
                textCapitalization: TextCapitalization.sentences,
                decoration: InputDecoration(
                  labelText: widget.labelText,
                  prefixIcon: const Icon(Icons.notes),
                ),
              ),
            ),
            const SizedBox(width: 8),
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: IconButton.filledTonal(
                tooltip: _listening ? l.rate_voice_stop : l.note_voice_tooltip,
                constraints: const BoxConstraints(minWidth: 56, minHeight: 56),
                iconSize: 28,
                isSelected: _listening,
                icon: const Icon(Icons.mic_none),
                selectedIcon: const Icon(Icons.stop_circle),
                onPressed: widget.enabled ? _toggle : null,
              ),
            ),
          ],
        ),
        if (_listening)
          _VoiceNote(
            icon: Icons.graphic_eq,
            color: AtolColors.blue,
            text: l.note_voice_listening,
          )
        else if (_note != null)
          _VoiceNote(
            icon: _noteIsError ? Icons.info_outline : Icons.check_circle,
            color: _noteIsError ? AtolColors.warningText : AtolColors.success,
            text: _note!,
          ),
      ],
    );
  }
}

class _VoiceNote extends StatelessWidget {
  const _VoiceNote({
    required this.icon,
    required this.color,
    required this.text,
  });

  final IconData icon;
  final Color color;
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 6),
    child: Semantics(
      liveRegion: true,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 20, color: color),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              text,
              style: Theme.of(
                context,
              ).textTheme.bodyMedium?.copyWith(color: color),
            ),
          ),
        ],
      ),
    ),
  );
}
