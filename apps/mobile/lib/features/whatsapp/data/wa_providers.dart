import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/features/whatsapp/data/wa_repository.dart';
import 'package:atol_mobile/features/whatsapp/domain/wa_models.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final waRepositoryProvider = Provider<WaRepository>(
  (ref) => WaRepository(ref.watch(dioProvider)),
);

final FutureProvider<List<WaConversation>> waConversationsProvider =
    FutureProvider.autoDispose<List<WaConversation>>(
      (ref) => ref.watch(waRepositoryProvider).conversations(),
    );

/// Keyed by id (family provider).
// ignore: specify_nonobvious_property_types
final waConversationProvider = FutureProvider.autoDispose
    .family<WaConversation, String>(
      (ref, id) => ref.watch(waRepositoryProvider).conversation(id),
    );

/// Keyed by id (family provider).
// ignore: specify_nonobvious_property_types
final waMessagesProvider = FutureProvider.autoDispose
    .family<({List<WaMessage> items, String? next}), String>(
      (ref, id) => ref.watch(waRepositoryProvider).messages(id),
    );

/// `language` is `HI` or `EN`.
// ignore: specify_nonobvious_property_types
final waQuickRepliesProvider = FutureProvider.autoDispose
    .family<List<WaQuickReply>, String>(
      (ref, lang) => ref.watch(waRepositoryProvider).quickReplies(lang),
    );

/// Keyed by id (family provider).
// ignore: specify_nonobvious_property_types
final waTemplatesProvider = FutureProvider.autoDispose
    .family<List<WaTemplate>, String>(
      (ref, lang) => ref.watch(waRepositoryProvider).approvedTemplates(lang),
    );
