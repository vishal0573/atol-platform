import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:speech_to_text/speech_to_text.dart';

/// On-device speech recognition behind one small interface, so screens and
/// tests never touch the plugin directly.
abstract class SpeechInput {
  /// Starts listening. Returns false when speech is not available (no
  /// recogniser, permission refused). [onResult] gets the text heard so far
  /// and whether it is final.
  Future<bool> start({
    required String localeId,
    required void Function(String text, {required bool isFinal}) onResult,
    void Function()? onDone,
  });

  Future<void> stop();

  /// True when the last [start] failed because the microphone or speech
  /// permission is blocked (the person must allow it in Settings).
  bool get permissionDenied;
}

/// `speech_to_text` (catalog: on-device STT, en-IN and hi-IN).
class PluginSpeechInput implements SpeechInput {
  final SpeechToText _stt = SpeechToText();
  bool _ready = false;
  bool _denied = false;

  @override
  bool get permissionDenied => _denied;
  void Function()? _onDone;

  @override
  Future<bool> start({
    required String localeId,
    required void Function(String text, {required bool isFinal}) onResult,
    void Function()? onDone,
  }) async {
    _onDone = onDone;
    _denied = false;
    try {
      if (!_ready) {
        _ready = await _stt.initialize(
          onStatus: (s) {
            if (s == 'done' || s == 'notListening') _onDone?.call();
          },
          onError: (_) => _onDone?.call(),
        );
      }
      if (!_ready) {
        _denied = await _isDenied();
        return false;
      }
      await _stt.listen(
        listenOptions: SpeechListenOptions(
          localeId: localeId,
          listenFor: const Duration(seconds: 12),
          pauseFor: const Duration(seconds: 3),
        ),
        onResult: (r) => onResult(r.recognizedWords, isFinal: r.finalResult),
      );
      return true;
    } on Object {
      // No plugin (tests, desktop) or the recogniser failed to start.
      return false;
    }
  }

  Future<bool> _isDenied() async {
    try {
      if (_stt.lastError?.errorMsg == 'error_permission') return true;
      return !await _stt.hasPermission;
    } on Object {
      return false;
    }
  }

  @override
  Future<void> stop() async {
    try {
      await _stt.stop();
    } on Object {
      // Nothing to stop.
    }
  }
}

final speechInputProvider = Provider<SpeechInput>((ref) => PluginSpeechInput());
