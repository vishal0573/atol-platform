import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

/// A task row / detail from `GET /tasks`. `remainingSec` is counted by the
/// server in working time; the app counts down from [fetchedAt] so the
/// number on screen keeps moving between refreshes.
@immutable
class AtolTask {
  const AtolTask({
    required this.id,
    required this.type,
    required this.status,
    required this.priority,
    required this.escalationLevel,
    required this.overdue,
    required this.fetchedAt,
    this.dueAt,
    this.ackDueAt,
    this.remainingSec,
    this.ackRemainingSec,
    this.requirementKind,
    this.requirementId,
    this.requirementNumber,
    this.branchName,
    this.assigneeName,
    this.assigneeMobile,
    this.canAcknowledge = false,
    this.canEscalate = false,
    this.canReassign = false,
    this.reassignFlagged = false,
    this.escalations = const [],
    this.events = const [],
  });

  factory AtolTask.fromJson(Map<String, dynamic> j, {DateTime? now}) {
    final req = (j['requirement'] as Map?)?.cast<String, dynamic>();
    final actions = (j['actions'] as Map?)?.cast<String, dynamic>() ?? const {};
    return AtolTask(
      id: j['id'] as String,
      type: asString(j['type']) ?? 'GENERAL',
      status: (j['status'] as String? ?? 'OPEN').toLowerCase(),
      priority: (j['priority'] as String? ?? 'NORMAL').toUpperCase(),
      escalationLevel: (j['escalationLevel'] as num?)?.toInt() ?? 0,
      overdue: j['overdue'] == true,
      fetchedAt: now ?? DateTime.now(),
      dueAt: asDate(j['dueAt']),
      ackDueAt: asDate(j['ackDueAt']),
      remainingSec: (j['remainingSec'] as num?)?.toInt(),
      ackRemainingSec: (j['ackRemainingSec'] as num?)?.toInt(),
      requirementKind: asString(req?['kind']),
      requirementId: asString(req?['id']),
      requirementNumber: asString(req?['number']),
      branchName: asString((j['branch'] as Map?)?['name']),
      assigneeName: asString((j['assignee'] as Map?)?['name']),
      assigneeMobile: asString((j['assignee'] as Map?)?['mobile']),
      canAcknowledge: actions['acknowledge'] == true,
      canEscalate: actions['escalate'] == true,
      canReassign: actions['reassign'] == true,
      reassignFlagged: j['reassignFlaggedAt'] != null,
      escalations: [
        for (final e in (j['escalations'] as List? ?? const []))
          if (e is Map) TaskEscalationStep.fromJson(e.cast<String, dynamic>()),
      ],
      events: [
        for (final e in (j['events'] as List? ?? const []))
          if (e is Map) TaskEvent.fromJson(e.cast<String, dynamic>()),
      ],
    );
  }

  final String id;

  /// `BRANCH_ACK`, `QUOTE_COLLECTION` ...
  final String type;

  /// Lower-case: open, acknowledged, paused, completed, cancelled.
  final String status;
  final String priority;
  final int escalationLevel;
  final bool overdue;
  final DateTime fetchedAt;
  final DateTime? dueAt;
  final DateTime? ackDueAt;
  final int? remainingSec;
  final int? ackRemainingSec;
  final String? requirementKind;
  final String? requirementId;
  final String? requirementNumber;
  final String? branchName;
  final String? assigneeName;

  /// Phone of the person responsible, for the "Call" button (managers).
  final String? assigneeMobile;
  final bool canAcknowledge;
  final bool canEscalate;

  /// Managers (branch manager and above) may give the task to someone else.
  final bool canReassign;

  /// The owner left or moved: a manager must give the task to someone else
  /// (`reassignFlaggedAt` is set).
  final bool reassignFlagged;
  final List<TaskEscalationStep> escalations;
  final List<TaskEvent> events;

  bool get isRunning => status == 'open' || status == 'acknowledged';
  bool get needsAck => status == 'open';

  /// Seconds left to the deadline that matters now (the acknowledgement
  /// deadline while the task is still open), counted down from [fetchedAt].
  /// Negative when late. Null when no clock runs.
  int? remainingAt(DateTime now) {
    final base = status == 'open' && ackRemainingSec != null
        ? ackRemainingSec
        : remainingSec;
    if (base == null || !isRunning) return null;
    return base - now.difference(fetchedAt).inSeconds;
  }

  bool isOverdueAt(DateTime now) {
    if (!isRunning) return false;
    final r = remainingAt(now);
    return overdue || (r != null && r <= 0);
  }

  AtolTask copyAcknowledged() => AtolTask(
    id: id,
    type: type,
    status: 'acknowledged',
    priority: priority,
    escalationLevel: escalationLevel,
    overdue: overdue,
    fetchedAt: fetchedAt,
    dueAt: dueAt,
    ackDueAt: ackDueAt,
    remainingSec: remainingSec,
    requirementKind: requirementKind,
    requirementId: requirementId,
    requirementNumber: requirementNumber,
    branchName: branchName,
    assigneeName: assigneeName,
    assigneeMobile: assigneeMobile,
    canEscalate: canEscalate,
    canReassign: canReassign,
    reassignFlagged: reassignFlagged,
    escalations: escalations,
    events: events,
  );
}

/// One rung of the escalation ladder that has fired for a task.
@immutable
class TaskEscalationStep {
  const TaskEscalationStep({
    required this.level,
    required this.reason,
    this.targetName,
    this.firedAt,
    this.acknowledgedAt,
    this.acknowledgedByName,
  });

  factory TaskEscalationStep.fromJson(Map<String, dynamic> j) =>
      TaskEscalationStep(
        level: (j['level'] as num?)?.toInt() ?? 0,
        reason: asString(j['reason']) ?? 'MANUAL',
        targetName: asString((j['targetEmployee'] as Map?)?['name']),
        firedAt: asDate(j['firedAt']),
        acknowledgedAt: asDate(j['acknowledgedAt']),
        acknowledgedByName: asString((j['acknowledgedBy'] as Map?)?['name']),
      );

  final int level;
  final String reason;
  final String? targetName;
  final DateTime? firedAt;
  final DateTime? acknowledgedAt;
  final String? acknowledgedByName;

  bool get acknowledged => acknowledgedAt != null;
}

@immutable
class TaskEvent {
  const TaskEvent({required this.event, this.actorName, this.at});

  factory TaskEvent.fromJson(Map<String, dynamic> j) => TaskEvent(
    event: asString(j['event']) ?? '',
    actorName: asString(j['actorName']),
    at: asDate(j['createdAt']),
  );

  final String event;
  final String? actorName;
  final DateTime? at;
}

/// A colleague who can take over a task.
@immutable
class TaskPerson {
  const TaskPerson({required this.id, required this.name, this.designation});

  factory TaskPerson.fromJson(Map<String, dynamic> j) => TaskPerson(
    id: j['id'] as String,
    name: asString(j['name']) ?? '-',
    designation: asString((j['designation'] as Map?)?['name']),
  );

  /// Employee id (what `assigneeId` expects).
  final String id;
  final String name;
  final String? designation;
}
