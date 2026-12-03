import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/features/whatsapp/domain/wa_models.dart';
import 'package:dio/dio.dart';

/// WhatsApp conversations assigned to me. Replies need the network (a message
/// cannot wait in a queue and still be a reply); lists are read live.
class WaRepository {
  WaRepository(this.dio);

  final Dio dio;

  Future<List<WaConversation>> conversations() => guardApi(() async {
    final res = await dio.get<dynamic>(
      '/wa/conversations',
      queryParameters: {'assignedTo': 'me', 'limit': 50},
    );
    return asJsonList(res.data).map(WaConversation.fromJson).toList();
  });

  Future<WaConversation> conversation(String id) => guardApi(() async {
    final res = await dio.get<dynamic>('/wa/conversations/$id');
    return WaConversation.fromJson(asJsonMap(res.data));
  });

  /// Newest first, as the API sends them. [cursor] loads older messages.
  Future<({List<WaMessage> items, String? next})> messages(
    String id, {
    String? cursor,
  }) => guardApi(() async {
    final res = await dio.get<dynamic>(
      '/wa/conversations/$id/messages',
      queryParameters: {'limit': 40, 'cursor': ?cursor},
    );
    final body = res.data;
    final next = body is Map
        ? asString((body['meta'] as Map?)?['nextCursor'])
        : null;
    return (
      items: asJsonList(body).map(WaMessage.fromJson).toList(),
      next: next,
    );
  });

  Future<void> markRead(String id) => guardApi(() async {
    await dio.post<dynamic>('/wa/conversations/$id/read');
  });

  static Options? _keyed(String? key) =>
      key == null ? null : Options(headers: {'Idempotency-Key': key});

  /// Session text (inside the 24-hour window). The API requires an
  /// `Idempotency-Key`; pass the same [idempotencyKey] when retrying the same
  /// text after a lost answer so the reply is never sent twice.
  Future<void> replyText(
    String id,
    String text, {
    String? idempotencyKey,
  }) => guardApi(() async {
    await dio.post<dynamic>(
      '/wa/conversations/$id/messages',
      data: {'text': text.trim()},
      options: _keyed(idempotencyKey),
    );
  });

  /// Approved template (outside the window).
  Future<void> replyTemplate(
    String id,
    TemplateChoice c, {
    String? idempotencyKey,
  }) => guardApi(() async {
    await dio.post<dynamic>(
      '/wa/conversations/$id/messages',
      data: {'templateCode': c.template.code, 'vars': c.vars},
      options: _keyed(idempotencyKey),
    );
  });

  Future<List<WaQuickReply>> quickReplies(String language) =>
      guardApi(() async {
        final res = await dio.get<dynamic>(
          '/quick-replies',
          queryParameters: {'language': language},
        );
        return asJsonList(res.data).map(WaQuickReply.fromJson).toList();
      });

  /// Approved templates the person may send (UTILITY only, the one category
  /// the reply endpoint accepts). Today the API lists them for template
  /// managers only (`comms.templates`), so 403 (or 404 while a `wa.reply`
  /// list is not deployed) means "no template available to you".
  Future<List<WaTemplate>> approvedTemplates(String language) =>
      guardApi(() async {
        final res = await dio.get<dynamic>(
          '/message-templates',
          queryParameters: {
            'status': 'APPROVED',
            'category': 'UTILITY',
            'language': language,
            'pageSize': 50,
          },
        );
        return [
          for (final m in asJsonList(res.data))
            if (m['sendable'] != false) WaTemplate.fromJson(m),
        ];
      });
}
