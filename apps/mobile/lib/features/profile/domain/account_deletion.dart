import 'package:flutter/foundation.dart';

/// One account-deletion request of the signed-in user (`/me/account-deletion`).
@immutable
class AccountDeletionRequest {
  const AccountDeletionRequest({
    required this.id,
    required this.status,
    required this.requestedAt,
    this.processedAt,
  });

  factory AccountDeletionRequest.fromJson(Map<String, dynamic> json) =>
      AccountDeletionRequest(
        id: json['id']?.toString() ?? '',
        status: json['status']?.toString() ?? 'REQUESTED',
        requestedAt:
            DateTime.tryParse(json['requestedAt']?.toString() ?? '') ??
            DateTime.fromMillisecondsSinceEpoch(0, isUtc: true),
        processedAt: DateTime.tryParse(json['processedAt']?.toString() ?? ''),
      );

  final String id;

  /// `REQUESTED` while waiting; anything else is finished or cancelled.
  final String status;
  final DateTime requestedAt;
  final DateTime? processedAt;

  bool get isPending => status == 'REQUESTED';
}
