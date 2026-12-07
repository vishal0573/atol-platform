// Deadline-extension and costlier-vendor approvals parse from the pending list.
import 'package:atol_mobile/features/approvals/domain/approval_models.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('costlier selection keeps variance and a mandatory reject reason', () {
    final a = PendingApproval.tryParse({
      'type': 'COSTLIER_SELECTION',
      'entityId': 'q1',
      'title': 'PLC-1',
      'requestedAt': '2026-12-01T10:00:00Z',
      'approvePath': '/approvals/a1/approve',
      'rejectPath': '/approvals/a1/reject',
      'reasonRequiredOnReject': true,
      'detail': {'variancePct': 12.5},
    })!;
    expect(a.type, ApprovalType.costlierSelection);
    expect(a.variancePct, 12.5);
    expect(a.reasonRequiredOnReject, isTrue);
    expect(a.approvePath, '/approvals/a1/approve');
  });

  test('deadline extension carries the requested deadline', () {
    final a = PendingApproval.tryParse({
      'type': 'DEADLINE_EXTENSION',
      'entityId': 'e1',
      'title': 'ENQ-1',
      'requestedAt': '2026-12-01T10:00:00Z',
      'approvePath': '/approvals/a2/approve',
      'rejectPath': '/approvals/a2/reject',
      'reasonRequiredOnReject': false,
      'detail': {'requestedDeadlineAt': '2026-12-09T10:00:00Z'},
    })!;
    expect(a.type, ApprovalType.deadlineExtension);
    expect(a.requestedDeadlineAt, isNotNull);
    expect(a.reasonRequiredOnReject, isFalse);
  });
}
