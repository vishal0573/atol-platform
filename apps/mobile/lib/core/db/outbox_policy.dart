/// What a queued write is, and how the app treats a server rejection of it
/// (doc 11 s4.2 conflict policy). Pure functions, unit tested.
enum OutboxKind {
  quote,
  quoteChange,
  quoteWithdraw,
  quoteDecline,
  taskAck,
  taskEscalate,
  fleetStatus,
  vehicleAvailability,
  vehicleAdd,
  waReply,
  enquiry,
  language,
  announcementRead,
  other,
}

OutboxKind outboxKindOf(String method, String path) {
  final m = method.toUpperCase();
  if (path == '/vendor/quotes' || path == '/quotes/assisted') {
    return OutboxKind.quote;
  }
  if (path == '/vendor/quotes/decline') return OutboxKind.quoteDecline;
  if (RegExp(r'^/vendor/quotes/[^/]+/withdraw$').hasMatch(path)) {
    return OutboxKind.quoteWithdraw;
  }
  if (RegExp(r'^/vendor/quotes/[^/]+$').hasMatch(path)) {
    return OutboxKind.quoteChange;
  }
  if (RegExp(r'^/tasks/[^/]+/acknowledge$').hasMatch(path)) {
    return OutboxKind.taskAck;
  }
  if (RegExp(r'^/tasks/[^/]+/escalate$').hasMatch(path)) {
    return OutboxKind.taskEscalate;
  }
  if (RegExp(r'^/fleet/own/[^/]+/status$').hasMatch(path)) {
    return OutboxKind.fleetStatus;
  }
  if (RegExp(r'^/vendor/vehicles/[^/]+/availability$').hasMatch(path)) {
    return OutboxKind.vehicleAvailability;
  }
  if (path == '/vendor/vehicles' && m == 'POST') return OutboxKind.vehicleAdd;
  if (RegExp(r'^/wa/conversations/[^/]+/messages$').hasMatch(path)) {
    return OutboxKind.waReply;
  }
  if (path.startsWith('/enquiries') && m == 'POST') return OutboxKind.enquiry;
  if (path == '/me' && m == 'PATCH') return OutboxKind.language;
  if (RegExp(r'^/announcements/[^/]+/read$').hasMatch(path)) {
    return OutboxKind.announcementRead;
  }
  return OutboxKind.other;
}

/// Rejections that mean "the situation changed while the phone was offline":
/// the entry is kept for the person to read, never retried automatically, and
/// retrying by hand is not offered (it would be refused again).
const conflictCodes = {
  'QUOTE_DEADLINE_PASSED',
  'REQUIREMENT_CLOSED',
  'VERSION_CONFLICT',
  'QUOTE_LOCKED',
  'INVALID_STATE_TRANSITION',
  'DUPLICATE',
};

bool isConflictCode(String? code) =>
    code != null && conflictCodes.contains(code);

/// The server says the wanted state already holds, so the write counts as
/// done: a task acknowledged on another phone.
bool isAlreadyDone(String path, String? code) =>
    (code == 'ALREADY_ACKNOWLEDGED' &&
        RegExp(r'^/tasks/[^/]+/acknowledge$').hasMatch(path)) ||
    // A withdrawn or expired announcement needs no read receipt any more.
    (code == 'NOT_FOUND' &&
        RegExp(r'^/announcements/[^/]+/read$').hasMatch(path));
