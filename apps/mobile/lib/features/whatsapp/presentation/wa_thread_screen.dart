import 'dart:async';

import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/l10n/locale_controller.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/theme/status_tokens.g.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/profile/application/me_providers.dart';
import 'package:atol_mobile/features/quotes/presentation/quote_form_widgets.dart';
import 'package:atol_mobile/features/whatsapp/data/wa_providers.dart';
import 'package:atol_mobile/features/whatsapp/domain/wa_models.dart';
import 'package:atol_mobile/features/whatsapp/presentation/wa_conversations_screen.dart';
import 'package:atol_mobile/features/whatsapp/presentation/wa_template_picker.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';

/// One WhatsApp conversation: messages, a reply box with quick replies, and
/// the approved-template route when the 24-hour window is closed (ATOL-428).
class WaThreadScreen extends ConsumerStatefulWidget {
  const WaThreadScreen({required this.id, super.key});

  final String id;

  @override
  ConsumerState<WaThreadScreen> createState() => _WaThreadScreenState();
}

class _WaThreadScreenState extends ConsumerState<WaThreadScreen> {
  final _text = TextEditingController();
  bool _sending = false;
  String? _error;
  bool _markedRead = false;

  // One Idempotency-Key per send. It is kept while the outcome is unknown
  // (network lost) so tapping send again for the same text cannot send twice.
  String? _sendKey;
  String? _sendKeyFor;

  String _keyFor(String what) {
    if (_sendKeyFor != what) {
      _sendKey = const Uuid().v4();
      _sendKeyFor = what;
    }
    return _sendKey!;
  }

  void _forgetKeyUnless(Failure f) {
    if (f is NetworkFailure || f is ServerFailure) return;
    _sendKey = null;
    _sendKeyFor = null;
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  String _vendorLang(WaConversation c) =>
      c.vendorLanguage ??
      (ref.read(localeProvider).languageCode == 'hi' ? 'HI' : 'EN');

  void _reload() {
    ref
      ..invalidate(waMessagesProvider(widget.id))
      ..invalidate(waConversationProvider(widget.id))
      ..invalidate(waConversationsProvider);
  }

  Future<void> _sendText(WaConversation c) async {
    final l = AppLocalizations.of(context);
    final text = _text.text.trim();
    if (text.isEmpty || _sending) return;
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      await ref
          .read(waRepositoryProvider)
          .replyText(widget.id, text, idempotencyKey: _keyFor('t:$text'));
      _sendKey = null;
      _sendKeyFor = null;
      _text.clear();
      _reload();
    } on Object catch (e) {
      final f = failureFrom(e);
      _forgetKeyUnless(f);
      if (f.code == 'WA_WINDOW_CLOSED') {
        // Outside the 24-hour window: only an approved template can go.
        if (mounted) await _sendTemplate(c);
      } else if (mounted) {
        setState(
          () => _error = isWaNotConnected(f)
              ? l.wa_not_connected_body
              : failureMessage(l, f),
        );
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _sendTemplate(WaConversation c) async {
    final l = AppLocalizations.of(context);
    final choice = await pickWaTemplate(context, language: _vendorLang(c));
    if (choice == null || !mounted) return;
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      await ref
          .read(waRepositoryProvider)
          .replyTemplate(
            widget.id,
            choice,
            idempotencyKey: _keyFor(
              'm:${choice.template.code}:${choice.vars}',
            ),
          );
      _sendKey = null;
      _sendKeyFor = null;
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(l.wa_template_sent)),
      );
      _reload();
    } on Object catch (e) {
      final f = failureFrom(e);
      _forgetKeyUnless(f);
      if (mounted) {
        setState(
          () => _error = isWaNotConnected(f)
              ? l.wa_not_connected_body
              : failureMessage(l, f),
        );
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _quickReply(WaConversation c) async {
    final picked = await showModalBottomSheet<WaQuickReply>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => QuickReplySheet(language: _vendorLang(c)),
    );
    if (picked != null) {
      _text
        ..text = picked.body
        ..selection = TextSelection.collapsed(offset: picked.body.length);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final conv = ref.watch(waConversationProvider(widget.id));
    final msgs = ref.watch(waMessagesProvider(widget.id));
    if (!_markedRead && conv.hasValue) {
      _markedRead = true;
      if (conv.requireValue.unreadCount > 0) {
        unawaited(
          ref
              .read(waRepositoryProvider)
              .markRead(widget.id)
              .then((_) => ref.invalidate(waConversationsProvider))
              .catchError((Object _) {}),
        );
      }
    }
    return Scaffold(
      appBar: AtolAppBar(
        title: conv.hasValue ? waDisplayName(l, conv.requireValue) : l.wa_title,
      ),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: switch ((conv, msgs)) {
              (AsyncData(value: final c), AsyncData(value: final m)) => Column(
                children: [
                  Expanded(child: WaMessageList(messages: m.items)),
                  // Read-only for people without `wa.reply` (profile known).
                  if (ref.watch(meProvider).value?.can('wa.reply') ?? true)
                    WaComposer(
                      conv: c,
                      controller: _text,
                      sending: _sending,
                      error: _error,
                      onSend: () => _sendText(c),
                      onQuick: () => _quickReply(c),
                      onTemplate: () => _sendTemplate(c),
                    ),
                ],
              ),
              (AsyncError(:final error), _) ||
              (_, AsyncError(:final error)) => _errorView(error),
              _ => const SingleChildScrollView(child: SkeletonList()),
            },
          ),
        ],
      ),
    );
  }

  Widget _errorView(Object e) {
    final f = failureFrom(e);
    if (f is ForbiddenFailure) return const ForbiddenView();
    if (isWaNotConnected(f)) return const WaNotConnectedView();
    return ErrorView(failure: f, onRetry: _reload);
  }
}

/// Messages, newest at the bottom.
class WaMessageList extends StatelessWidget {
  const WaMessageList({required this.messages, super.key});

  /// Newest first (as the API sends them).
  final List<WaMessage> messages;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    if (messages.isEmpty) {
      return EmptyView(
        title: l.wa_no_messages,
        icon: Icons.chat_bubble_outline,
      );
    }
    return ListView.builder(
      reverse: true,
      padding: const EdgeInsets.all(16),
      itemCount: messages.length,
      itemBuilder: (_, i) => WaBubble(message: messages[i]),
    );
  }
}

class WaBubble extends StatelessWidget {
  const WaBubble({required this.message, super.key});

  final WaMessage message;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final m = message;
    final lang = Localizations.localeOf(context).languageCode;
    final token = statusTokens['message_delivery.${m.status}'];
    final failed = m.status == 'failed';
    return Align(
      alignment: m.incoming ? Alignment.centerLeft : Alignment.centerRight,
      child: Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.all(12),
        constraints: BoxConstraints(
          maxWidth: MediaQuery.sizeOf(context).width * 0.82,
        ),
        decoration: BoxDecoration(
          color: failed
              ? AtolColors.dangerTint
              : m.incoming
              ? AtolColors.neutralTint
              : AtolColors.blue100,
          borderRadius: BorderRadius.circular(14),
          border: failed ? Border.all(color: AtolColors.danger) : null,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              m.body ?? l.wa_media_message,
              style: t.bodyLarge,
            ),
            const SizedBox(height: 6),
            Wrap(
              spacing: 6,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text(
                  AtolDates.timeOf(context, m.at),
                  style: t.bodySmall?.copyWith(
                    color: AtolColors.textSecondary,
                  ),
                ),
                if (!m.incoming && token != null) ...[
                  Icon(token.icon, size: 16, color: token.color.solid),
                  Text(
                    token.label(lang),
                    style: t.bodySmall?.copyWith(color: token.color.text),
                  ),
                ],
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// Reply box, or the template button when the 24-hour window is closed.
class WaComposer extends StatelessWidget {
  const WaComposer({
    required this.conv,
    required this.controller,
    required this.sending,
    required this.onSend,
    required this.onQuick,
    required this.onTemplate,
    this.error,
    super.key,
  });

  final WaConversation conv;
  final TextEditingController controller;
  final bool sending;
  final String? error;
  final VoidCallback onSend;
  final VoidCallback onQuick;
  final VoidCallback onTemplate;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Material(
      shape: const Border(top: BorderSide(color: AtolColors.border)),
      color: Theme.of(context).colorScheme.surface,
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (error != null) ...[
                InlineNotice(text: error!),
                const SizedBox(height: 8),
              ],
              if (!conv.windowOpen) ...[
                InlineNotice(
                  text: l.err_wa_window_closed,
                  icon: Icons.lock_clock,
                  warning: true,
                ),
                const SizedBox(height: 8),
                BigButton(
                  label: l.wa_send_template,
                  icon: Icons.description_outlined,
                  loading: sending,
                  onPressed: onTemplate,
                ),
              ] else
                Row(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    IconButton(
                      tooltip: l.wa_quick_replies,
                      constraints: const BoxConstraints(
                        minWidth: 48,
                        minHeight: 48,
                      ),
                      icon: const Icon(Icons.bolt),
                      onPressed: onQuick,
                    ),
                    Expanded(
                      child: TextField(
                        controller: controller,
                        minLines: 1,
                        maxLines: 4,
                        maxLength: 4096,
                        buildCounter:
                            (
                              _, {
                              required currentLength,
                              required isFocused,
                              maxLength,
                            }) => null,
                        textCapitalization: TextCapitalization.sentences,
                        decoration: InputDecoration(hintText: l.wa_reply_hint),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton.filled(
                      tooltip: l.wa_send,
                      constraints: const BoxConstraints(
                        minWidth: 56,
                        minHeight: 56,
                      ),
                      icon: sending
                          ? const SizedBox.square(
                              dimension: 24,
                              child: CircularProgressIndicator(
                                strokeWidth: 3,
                                color: Colors.white,
                              ),
                            )
                          : const Icon(Icons.send),
                      onPressed: sending ? null : onSend,
                    ),
                  ],
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Canned replies in the vendor's language; tap one to fill the reply box.
class QuickReplySheet extends ConsumerWidget {
  const QuickReplySheet({required this.language, super.key});

  final String language;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final list = ref.watch(waQuickRepliesProvider(language));
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              l.wa_quick_replies,
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 8),
            list.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (e, _) => ErrorView(
                failure: failureFrom(e),
                onRetry: () => ref.invalidate(waQuickRepliesProvider(language)),
              ),
              data: (items) => items.isEmpty
                  ? Text(l.wa_no_quick_replies)
                  : Flexible(
                      child: ListView(
                        shrinkWrap: true,
                        children: [
                          for (final q in items)
                            ListTile(
                              minVerticalPadding: 12,
                              leading: const Icon(Icons.bolt),
                              title: Text(q.title),
                              subtitle: Text(q.body),
                              onTap: () => Navigator.pop(context, q),
                            ),
                        ],
                      ),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
