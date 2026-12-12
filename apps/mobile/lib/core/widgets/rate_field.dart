import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/inr_input.dart';
import 'package:atol_mobile/core/voice/speech_input.dart';
import 'package:atol_mobile/core/voice/spoken_number.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Rate entry for low-literacy users: a big numeric keypad field with the
/// rupee sign, live Indian grouping (1,25,000), the amount in words below it,
/// and a microphone button to say the rate ("पंद्रह हज़ार", "fifteen thousand").
/// What was heard is written into the field so the person can check it.
class RateField extends ConsumerStatefulWidget {
  const RateField({
    required this.controller,
    required this.label,
    this.validator,
    this.enabled = true,
    this.onChanged,
    super.key,
  });

  final TextEditingController controller;
  final String label;
  final String? Function(String?)? validator;
  final bool enabled;
  final VoidCallback? onChanged;

  @override
  ConsumerState<RateField> createState() => _RateFieldState();
}

class _RateFieldState extends ConsumerState<RateField> {
  bool _listening = false;
  String? _note;
  bool _noteIsError = false;

  @override
  void initState() {
    super.initState();
    widget.controller.addListener(_rebuild);
  }

  @override
  void dispose() {
    widget.controller.removeListener(_rebuild);
    super.dispose();
  }

  void _rebuild() {
    if (mounted) setState(() {});
  }

  bool get _hindi => Localizations.localeOf(context).languageCode == 'hi';

  Future<void> _toggleVoice() async {
    final speech = ref.read(speechInputProvider);
    final l = AppLocalizations.of(context);
    if (_listening) {
      await speech.stop();
      if (mounted) setState(() => _listening = false);
      return;
    }
    setState(() {
      _note = null;
      _noteIsError = false;
    });
    final started = await speech.start(
      localeId: _hindi ? 'hi_IN' : 'en_IN',
      onResult: (text, {required isFinal}) {
        if (!mounted) return;
        final rupees = parseSpokenRupees(text);
        if (rupees != null) {
          final formatted = IndianGroupingFormatter.group('$rupees');
          widget.controller.value = TextEditingValue(
            text: formatted,
            selection: TextSelection.collapsed(offset: formatted.length),
          );
          widget.onChanged?.call();
        }
        if (isFinal) {
          setState(() {
            _listening = false;
            _noteIsError = rupees == null;
            _note = rupees == null
                ? l.rate_voice_not_understood
                : l.rate_voice_heard;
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
            : l.rate_voice_unavailable;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final rupees = IndianGroupingFormatter.rupees(widget.controller.text);
    final words = rupees == null ? '' : rupeesInWords(rupees, hindi: _hindi);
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
                keyboardType: TextInputType.number,
                textInputAction: TextInputAction.next,
                inputFormatters: const [IndianGroupingFormatter()],
                style: t.headlineMedium?.copyWith(
                  fontWeight: FontWeight.w700,
                  fontFeatures: const [FontFeature.tabularFigures()],
                ),
                onChanged: (_) => widget.onChanged?.call(),
                validator: widget.validator,
                decoration: InputDecoration(
                  labelText: widget.label,
                  prefixText: '₹ ',
                  prefixStyle: t.headlineMedium,
                ),
              ),
            ),
            const SizedBox(width: 8),
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: IconButton.filledTonal(
                tooltip: _listening ? l.rate_voice_stop : l.rate_voice_tooltip,
                constraints: const BoxConstraints(minWidth: 56, minHeight: 56),
                iconSize: 28,
                isSelected: _listening,
                icon: const Icon(Icons.mic_none),
                selectedIcon: const Icon(Icons.stop_circle),
                onPressed: widget.enabled ? _toggleVoice : null,
              ),
            ),
          ],
        ),
        if (_listening)
          _Note(
            icon: Icons.graphic_eq,
            color: AtolColors.blue,
            text: l.rate_voice_listening,
          )
        else if (_note != null)
          _Note(
            icon: _noteIsError ? Icons.info_outline : Icons.check_circle,
            color: _noteIsError ? AtolColors.warningText : AtolColors.success,
            text: _note!,
          ),
        if (words.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Semantics(
              liveRegion: true,
              child: Text(
                l.rate_words(words),
                style: t.bodyMedium?.copyWith(color: AtolColors.textSecondary),
              ),
            ),
          ),
      ],
    );
  }
}

class _Note extends StatelessWidget {
  const _Note({required this.icon, required this.color, required this.text});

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
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: color,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    ),
  );
}
