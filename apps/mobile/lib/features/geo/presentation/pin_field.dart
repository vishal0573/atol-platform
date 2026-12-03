import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/features/geo/data/geo_providers.dart';
import 'package:atol_mobile/features/geo/domain/pin_info.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// 6-digit PIN field that fills city, district and state (ATOL-325). A PIN
/// seen once is saved on the phone, so it also works offline. [onResolved]
/// gets the result, or null when the PIN is incomplete or unknown.
class PinField extends ConsumerStatefulWidget {
  const PinField({
    required this.onResolved,
    this.label,
    this.helper,
    this.controller,
    super.key,
  });

  final ValueChanged<PinInfo?> onResolved;
  final String? label;
  final String? helper;
  final TextEditingController? controller;

  @override
  ConsumerState<PinField> createState() => _PinFieldState();
}

class _PinFieldState extends ConsumerState<PinField> {
  late final TextEditingController _c =
      widget.controller ?? TextEditingController();
  PinInfo? _info;
  Failure? _failure;
  bool _loading = false;
  String _last = '';

  @override
  void dispose() {
    if (widget.controller == null) _c.dispose();
    super.dispose();
  }

  Future<void> _changed(String v) async {
    if (v == _last) return;
    _last = v;
    if (v.length < 6) {
      if (_info != null || _failure != null || _loading) {
        setState(() {
          _info = null;
          _failure = null;
          _loading = false;
        });
        widget.onResolved(null);
      }
      return;
    }
    setState(() {
      _loading = true;
      _failure = null;
      _info = null;
    });
    try {
      final info = await ref.read(pinRepositoryProvider).lookup(v);
      if (!mounted || _last != v) return;
      setState(() {
        _info = info;
        _loading = false;
      });
      widget.onResolved(info);
    } on Object catch (e) {
      if (!mounted || _last != v) return;
      setState(() {
        _failure = failureFrom(e);
        _loading = false;
      });
      widget.onResolved(null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final f = _failure;
    final error = f == null
        ? null
        : (f is NetworkFailure ? l.pin_offline_unknown : failureMessage(l, f));
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        TextFormField(
          controller: _c,
          keyboardType: TextInputType.number,
          inputFormatters: [
            FilteringTextInputFormatter.digitsOnly,
            LengthLimitingTextInputFormatter(6),
          ],
          onChanged: _changed,
          decoration: InputDecoration(
            labelText: widget.label ?? l.pin_label,
            helperText: widget.helper,
            helperMaxLines: 3,
            errorText: error,
            errorMaxLines: 3,
            prefixIcon: const Icon(Icons.pin_drop_outlined),
            suffixIcon: _loading
                ? const Padding(
                    padding: EdgeInsets.all(14),
                    child: SizedBox.square(
                      dimension: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    ),
                  )
                : null,
          ),
        ),
        if (_info != null)
          Semantics(
            liveRegion: true,
            container: true,
            child: Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(
                    Icons.check_circle,
                    size: 20,
                    color: AtolColors.success,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      l.pin_found(_info!.city, _info!.district, _info!.state),
                      style: t.bodyMedium,
                    ),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}
