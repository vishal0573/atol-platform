import 'dart:async';
import 'dart:io';

import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/voice_note_field.dart';
import 'package:atol_mobile/features/enquiries/data/attachment_picker.dart';
import 'package:atol_mobile/features/enquiries/data/enquiry_draft_store.dart';
import 'package:atol_mobile/features/enquiries/data/enquiry_providers.dart';
import 'package:atol_mobile/features/enquiries/data/enquiry_repository.dart';
import 'package:atol_mobile/features/enquiries/domain/enquiry_draft.dart';
import 'package:atol_mobile/features/enquiries/domain/pick_option.dart';
import 'package:atol_mobile/features/enquiries/presentation/copy_previous_screen.dart';
import 'package:atol_mobile/features/enquiries/presentation/picker_screen.dart';
import 'package:atol_mobile/features/geo/domain/pin_info.dart';
import 'package:atol_mobile/features/geo/presentation/pin_field.dart';
import 'package:atol_mobile/features/team_requirements/data/team_providers.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';

/// Quick post of ONE enquiry from the phone (ATOL-313): client, from, to,
/// vehicle type, number of vehicles and loading time. Needs a network: the
/// post step needs the server's enquiry id, so it cannot wait in the outbox.
/// The Idempotency-Key is created once per form, so a retry after a lost
/// answer never creates a second enquiry.
class EnquiryQuickPostScreen extends ConsumerStatefulWidget {
  const EnquiryQuickPostScreen({super.key});

  @override
  ConsumerState<EnquiryQuickPostScreen> createState() =>
      _EnquiryQuickPostScreenState();
}

class _EnquiryQuickPostScreenState
    extends ConsumerState<EnquiryQuickPostScreen> {
  final _form = GlobalKey<FormState>();
  final _remarks = TextEditingController();
  late String _idempotencyKey;
  EnquiryDraft _draft = const EnquiryDraft();

  bool _submitted = false;
  bool _busy = false;
  String? _error;
  String? _attachError;
  CreatedEnquiry? _created;
  bool _posted = false;
  bool _restored = false;
  PinInfo? _pin;

  @override
  void initState() {
    super.initState();
    final store = ref.read(enquiryDraftStoreProvider);
    final saved = store.load();
    _idempotencyKey = store.idempotencyKey ?? const Uuid().v4();
    if (saved != null && !saved.isEmpty) {
      _draft = saved;
      _restored = true;
      _remarks.text = saved.remarks;
    }
    _remarks.addListener(() {
      if (_remarks.text != _draft.remarks) {
        _draft = _draft.copyWith(remarks: _remarks.text);
        _persist();
      }
    });
  }

  @override
  void dispose() {
    _remarks.dispose();
    super.dispose();
  }

  bool get _locked => _created != null;

  /// Saved on the phone after every change: a lost signal or a closed app
  /// never loses the form (US-M21-07: drafts persist offline).
  void _persist() => unawaited(
    ref
        .read(enquiryDraftStoreProvider)
        .save(_draft, idempotencyKey: _idempotencyKey),
  );

  void _change(EnquiryDraft next) {
    setState(() {
      _draft = next;
      _error = null;
    });
    _persist();
  }

  Future<void> _pick(
    String title,
    PickSearch search,
    EnquiryDraft Function(PickOption) apply, {
    String? hint,
  }) async {
    final o = await pickOption(
      context,
      title: title,
      search: search,
      hint: hint,
    );
    if (o != null && mounted) _change(apply(o));
  }

  Future<void> _pickLoadingAt() async {
    final now = DateTime.now();
    final base = _draft.loadingAt ?? now.add(const Duration(hours: 4));
    final date = await showDatePicker(
      context: context,
      initialDate: base.isBefore(now) ? now : base,
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: now.add(const Duration(days: 365)),
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(base),
    );
    if (time == null || !mounted) return;
    _change(
      _draft.copyWith(
        loadingAt: DateTime(
          date.year,
          date.month,
          date.day,
          time.hour,
          time.minute,
        ),
      ),
    );
  }

  /// "Copy previous": everything except the date (US-M21-07.2).
  Future<void> _copyPrevious() async {
    final picked = await pickPreviousEnquiry(context);
    if (picked == null || !mounted) return;
    final replaced = _openServerDraftId;
    final l = AppLocalizations.of(context);
    var t = picked;
    var offline = false;
    var onServer = false;
    try {
      // Online: the server decides what may be copied.
      t = await ref
          .read(enquiryRepositoryProvider)
          .copyOnServer(picked.id, const Uuid().v4());
      onServer =
          true; // a DRAFT now exists on the server: this form continues it
    } on NetworkFailure {
      offline = true; // fall back to the copy saved on this phone
    } on Object {
      t = picked; // not reachable for this one: use the saved copy
    }
    if (!mounted) return;
    final copy = EnquiryDraft.fromTemplate(
      t,
      onServer: onServer,
    ).copyWith(copiedFrom: picked.number);
    _remarks.text = copy.remarks;
    _idempotencyKey = const Uuid().v4(); // a copy is a new enquiry
    setState(() {
      _draft = copy;
      _submitted = false;
      _restored = false;
      _attachError = null;
      _error = null;
    });
    _persist();
    unawaited(_dropServerDraft(replaced)); // the earlier copy is abandoned
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(
            offline
                ? '${l.enq_copy_done(picked.number)}\n${l.enq_copy_offline_note}'
                : l.enq_copy_done(picked.number),
          ),
        ),
      );
  }

  Future<void> _attach() async {
    final l = AppLocalizations.of(context);
    try {
      final f = await ref.read(attachmentPickerProvider).pick();
      if (f == null || !mounted) return;
      final problem = checkAttachment(f.name, f.size);
      if (problem != null) {
        setState(
          () => _attachError = switch (problem) {
            AttachmentProblem.type => l.enq_attach_type,
            AttachmentProblem.size => l.enq_attach_size,
            AttachmentProblem.empty => l.enq_attach_empty,
          },
        );
        return;
      }
      setState(() => _attachError = null);
      _change(
        _draft.copyWith(
          attachments: [
            ..._draft.attachments,
            DraftAttachment(name: f.name, path: f.path, size: f.size),
          ],
        ),
      );
    } on Object {
      if (mounted) setState(() => _attachError = l.err_unknown);
    }
  }

  void _removeAttachment(DraftAttachment a) => _change(
    _draft.copyWith(
      attachments: [
        for (final x in _draft.attachments)
          if (x.path != a.path) x,
      ],
    ),
  );

  /// The server DRAFT this form continues, if it was never sent on to be posted.
  String? get _openServerDraftId => _created == null ? _draft.serverId : null;

  /// Cancels an abandoned server DRAFT (made by "Copy previous") so it does
  /// not stay behind as an orphan. Best effort: the server only allows its
  /// creator, and only while it is a never-posted DRAFT.
  Future<void> _dropServerDraft(String? id) async {
    if (id == null) return;
    try {
      await ref.read(enquiryRepositoryProvider).discardDraft(id);
    } on Object {
      // offline or refused: the draft stays harmlessly as a DRAFT
    }
  }

  void _discardDraft() {
    unawaited(_dropServerDraft(_openServerDraftId));
    _draft =
        const EnquiryDraft(); // before clearing the field: its listener saves
    unawaited(ref.read(enquiryDraftStoreProvider).clear());
    _remarks.clear();
    setState(() {
      _restored = false;
      _submitted = false;
      _error = null;
      _attachError = null;
      _idempotencyKey = const Uuid().v4();
    });
  }

  bool get _complete => _draft.complete(DateTime.now());

  String _failureText(AppLocalizations l, Failure f) {
    if (f is ValidationFailure && f.fieldErrors.isNotEmpty) {
      return f.fieldErrors
          .map((e) => fieldErrorMessage(l, e))
          .toSet()
          .join('\n');
    }
    return failureMessage(l, f);
  }

  /// Sends the files that are not on the server yet; a file that vanished
  /// from the phone stops the post with a clear message.
  Future<List<String>?> _uploadAll(
    AppLocalizations l,
    EnquiryRepository repo,
  ) async {
    final ids = <String>[];
    for (final a in List.of(_draft.attachments)) {
      var id = a.uploadedId;
      if (id == null) {
        if (!File(a.path).existsSync()) {
          if (mounted) {
            _removeAttachment(a);
            setState(() => _attachError = l.enq_attach_gone);
          }
          return null;
        }
        id = await repo.uploadAttachment(path: a.path, name: a.name);
        if (!mounted) return null;
        _change(
          _draft.copyWith(
            attachments: [
              for (final x in _draft.attachments)
                if (x.path == a.path) x.uploaded(id) else x,
            ],
          ),
        );
      }
      ids.add(id);
    }
    return ids;
  }

  /// The form was started with an online "Copy previous", so the server
  /// already holds a DRAFT: the form's values go onto it and it is posted,
  /// instead of creating (and orphaning) a second enquiry. Null when a
  /// file stopped the update.
  Future<CreatedEnquiry?> _continueServerDraft(
    AppLocalizations l,
    EnquiryRepository repo,
    String serverId,
  ) async {
    final d = _draft;
    final Map<String, dynamic> body;
    if (d.rfq) {
      final ids = await _uploadAll(l, repo);
      if (ids == null) return null;
      body = {
        'type': 'RFQ',
        'duration': 'IMMEDIATE',
        'lines': const <Object>[],
        'attachmentFileIds': ids,
        'remarks': d.remarks.trim(),
      };
    } else {
      final routeId = await repo.resolveRoute(d.from!.id, d.to!.id);
      body = {
        'type': d.qty > 1 ? 'MULTIPLE' : 'SINGLE',
        'duration': 'IMMEDIATE',
        'lines': [
          {
            'routeId': routeId,
            'vehicleTypeId': d.vehicleType!.id,
            'qty': d.qty,
            'loadingAt': d.loadingAt!.toUtc().toIso8601String(),
            ...d.lineExtras,
          },
        ],
        'remarks': d.remarks.trim(),
      };
    }
    final c = await repo.updateDraft(
      id: serverId,
      version: _draft.serverVersion,
      clientId: d.client!.id,
      body: body,
    );
    if (mounted) {
      _draft = _draft.copyWith(serverVersion: c.version);
      _persist();
    }
    return c;
  }

  Future<void> _submit() async {
    if (_busy) return;
    setState(() => _submitted = true);
    if (!_complete) return;
    final l = AppLocalizations.of(context);
    final repo = ref.read(enquiryRepositoryProvider);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      var created = _created;
      if (created == null) {
        final serverId = _draft.serverId;
        if (serverId != null) {
          created = await _continueServerDraft(l, repo, serverId);
          if (created == null) return;
        } else if (_draft.rfq) {
          final ids = await _uploadAll(l, repo);
          if (ids == null) return;
          created = await repo.createRfq(
            idempotencyKey: _idempotencyKey,
            clientId: _draft.client!.id,
            attachmentFileIds: ids,
            summary: _draft.remarks,
          );
        } else {
          final routeId = await repo.resolveRoute(
            _draft.from!.id,
            _draft.to!.id,
          );
          created = await repo.create(
            idempotencyKey: _idempotencyKey,
            clientId: _draft.client!.id,
            routeId: routeId,
            vehicleTypeId: _draft.vehicleType!.id,
            qty: _draft.qty,
            loadingAt: _draft.loadingAt!,
            remarks: _draft.remarks,
          );
        }
        if (mounted) setState(() => _created = created);
      }
      try {
        await repo.post(created.id, version: created.version);
      } on Failure catch (f) {
        if (!needsConfirmation(f) || !mounted) rethrow;
        final answer = await _confirmPost(l, f);
        if (answer == null) {
          if (mounted) setState(() => _error = l.enq_saved_not_posted);
          return;
        }
        await repo.post(
          created.id,
          version: created.version,
          confirm: f.paramList('warnings'),
          duplicateReason: answer,
        );
      }
      await ref.read(enquiryDraftStoreProvider).clear();
      ref
        ..invalidate(teamEnquiriesProvider)
        ..invalidate(teamRequirementsProvider)
        ..invalidate(copyPreviousProvider);
      if (mounted) setState(() => _posted = true);
    } on Object catch (e) {
      if (mounted) {
        final failure = failureFrom(e);
        final text = _failureText(l, failure);
        setState(
          () => _error = [
            text,
            if (_created != null) l.enq_saved_not_posted,
            if (failure is NetworkFailure) l.enq_draft_kept,
          ].join('\n'),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// The server's warnings in the user's words: the similar open enquiries
  /// (with a reason box, required by the server) and the branches-only note.
  /// Returns the reason ('' when none is needed) or null when cancelled.
  Future<String?> _confirmPost(AppLocalizations l, Failure f) =>
      showDialog<String>(
        context: context,
        builder: (ctx) => _ConfirmPostDialog(failure: f),
      );

  void _reset() {
    _draft =
        const EnquiryDraft(); // before clearing the field: its listener saves
    unawaited(ref.read(enquiryDraftStoreProvider).clear());
    _remarks.clear();
    setState(() {
      _posted = false;
      _created = null;
      _submitted = false;
      _error = null;
      _idempotencyKey = const Uuid().v4();
    });
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final repo = ref.read(enquiryRepositoryProvider);
    if (_posted) {
      return Scaffold(
        appBar: AtolAppBar(title: l.enq_new_title),
        body: _PostedView(
          number: _created?.number ?? '',
          onDone: () => Navigator.of(context).maybePop(),
          onAnother: _reset,
        ),
      );
    }
    String? need({required bool missing}) =>
        _submitted && missing ? l.enq_required : null;
    final d = _draft;
    return Scaffold(
      appBar: AtolAppBar(title: l.enq_new_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: Form(
              key: _form,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (_restored) ...[
                    _InfoBanner(
                      text: l.enq_draft_restored,
                      actionLabel: l.enq_draft_discard,
                      onAction: _locked ? null : _discardDraft,
                    ),
                    const SizedBox(height: 12),
                  ],
                  SegmentedButton<bool>(
                    showSelectedIcon: false,
                    segments: [
                      ButtonSegment(
                        value: false,
                        label: Text(l.enq_type_vehicles),
                        icon: const Icon(Icons.local_shipping_outlined),
                      ),
                      ButtonSegment(
                        value: true,
                        label: Text(l.enq_type_rfq),
                        icon: const Icon(Icons.attach_file),
                      ),
                    ],
                    selected: {d.rfq},
                    onSelectionChanged: _locked
                        ? null
                        : (v) => _change(d.copyWith(rfq: v.first)),
                  ),
                  const SizedBox(height: 12),
                  OutlinedButton.icon(
                    onPressed: _locked || _busy ? null : _copyPrevious,
                    icon: const Icon(Icons.copy_all),
                    label: Text(l.enq_copy_previous),
                  ),
                  if (d.copiedFrom != null) ...[
                    const SizedBox(height: 8),
                    _InfoBanner(
                      text:
                          '${l.enq_copy_done(d.copiedFrom!)}\n'
                          '${l.enq_copy_keep_note}',
                    ),
                  ],
                  const SizedBox(height: 16),
                  PickerField(
                    label: l.enq_client,
                    icon: Icons.business,
                    value: d.client?.label,
                    error: need(missing: d.client == null),
                    onTap: _locked
                        ? null
                        : () => _pick(
                            l.enq_client,
                            repo.searchClients,
                            (o) => d.copyWith(client: o),
                          ),
                  ),
                  if (d.rfq) ...[
                    const SizedBox(height: 16),
                    _BranchesOnlyCard(
                      title: l.enq_branches_only_title,
                      body: l.enq_branches_only_body,
                    ),
                    const SizedBox(height: 16),
                    _AttachmentSection(
                      attachments: d.attachments,
                      error:
                          _attachError ??
                          (_submitted && d.missingAttachment
                              ? l.enq_attach_required
                              : null),
                      locked: _locked || _busy,
                      onPick: _attach,
                      onRemove: _removeAttachment,
                    ),
                  ] else ...[
                    const SizedBox(height: 16),
                    PickerField(
                      label: l.enq_from,
                      icon: Icons.trip_origin,
                      value: d.from?.label,
                      error: need(missing: d.from == null),
                      onTap: _locked
                          ? null
                          : () => _pick(
                              l.enq_from,
                              repo.searchLocations,
                              (o) => d.copyWith(from: o),
                              hint: l.enq_location_hint,
                            ),
                    ),
                    const SizedBox(height: 8),
                    PinField(
                      helper: l.enq_pin_helper,
                      onResolved: (info) {
                        _pin = info;
                        final id = info?.locationId;
                        if (info != null && id != null && !_locked) {
                          _change(
                            _draft.copyWith(
                              from: PickOption(id: id, label: info.city),
                            ),
                          );
                        } else {
                          setState(() {});
                        }
                      },
                    ),
                    if (_pin != null && _pin!.locationId == null)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text(
                          l.enq_pin_no_location,
                          style: Theme.of(context).textTheme.bodySmall
                              ?.copyWith(color: AtolColors.warningText),
                        ),
                      ),
                    const SizedBox(height: 16),
                    PickerField(
                      label: l.enq_to,
                      icon: Icons.place,
                      value: d.to?.label,
                      error: need(missing: d.to == null),
                      onTap: _locked
                          ? null
                          : () => _pick(
                              l.enq_to,
                              repo.searchLocations,
                              (o) => d.copyWith(to: o),
                              hint: l.enq_location_hint,
                            ),
                    ),
                    const SizedBox(height: 16),
                    PickerField(
                      label: l.enq_vehicle_type,
                      icon: Icons.local_shipping_outlined,
                      value: d.vehicleType?.label,
                      error: need(missing: d.vehicleType == null),
                      onTap: _locked
                          ? null
                          : () => _pick(
                              l.enq_vehicle_type,
                              repo.vehicleTypes,
                              (o) => d.copyWith(vehicleType: o),
                            ),
                    ),
                    const SizedBox(height: 16),
                    _QtyStepper(
                      qty: d.qty,
                      onChanged: _locked
                          ? null
                          : (v) => _change(d.copyWith(qty: v)),
                    ),
                    const SizedBox(height: 16),
                    PickerField(
                      label: l.enq_loading_time,
                      icon: Icons.event,
                      value: d.loadingAt == null
                          ? null
                          : '${AtolDates.date(d.loadingAt!.toUtc())} ${AtolDates.time(d.loadingAt!.toUtc())}',
                      error: _submitted && d.loadingAt == null
                          ? l.enq_required
                          : (_submitted &&
                                    d.loadingAt != null &&
                                    !d.loadingAt!.isAfter(DateTime.now())
                                ? l.err_loading_time_passed
                                : null),
                      onTap: _locked ? null : _pickLoadingAt,
                    ),
                  ],
                  const SizedBox(height: 16),
                  VoiceNoteField(
                    controller: _remarks,
                    enabled: !_locked,
                    maxLength: d.rfq ? 2000 : 300,
                    labelText: d.rfq ? l.enq_summary : l.enq_remarks,
                  ),
                  if (_busy && d.rfq && !_locked) ...[
                    const SizedBox(height: 8),
                    Text(l.enq_attach_uploading),
                  ],
                  if (_error != null) ...[
                    const SizedBox(height: 8),
                    _ErrorBanner(text: _error!),
                  ],
                  const SizedBox(height: 16),
                  BigButton(
                    label: _created == null
                        ? l.enq_post_button
                        : l.enq_post_now,
                    icon: Icons.send,
                    loading: _busy,
                    onPressed: _submit,
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _InfoBanner extends StatelessWidget {
  const _InfoBanner({required this.text, this.actionLabel, this.onAction});

  final String text;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AtolColors.blue50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AtolColors.blue),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.info_outline, color: AtolColors.blue),
          const SizedBox(width: 12),
          Expanded(child: Text(text)),
          if (actionLabel != null)
            TextButton(onPressed: onAction, child: Text(actionLabel!)),
        ],
      ),
    ),
  );
}

class _BranchesOnlyCard extends StatelessWidget {
  const _BranchesOnlyCard({required this.title, required this.body});

  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const ExcludeSemantics(child: Icon(Icons.account_tree_outlined)),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: t.titleMedium),
                  Text(body, style: t.bodyMedium),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _AttachmentSection extends StatelessWidget {
  const _AttachmentSection({
    required this.attachments,
    required this.error,
    required this.locked,
    required this.onPick,
    required this.onRemove,
  });

  final List<DraftAttachment> attachments;
  final String? error;
  final bool locked;
  final VoidCallback onPick;
  final ValueChanged<DraftAttachment> onRemove;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(l.enq_attach_title, style: t.titleMedium),
        Text(
          l.enq_attach_help,
          style: t.bodySmall?.copyWith(color: AtolColors.textSecondary),
        ),
        const SizedBox(height: 8),
        for (final a in attachments)
          ListTile(
            contentPadding: EdgeInsets.zero,
            minTileHeight: 56,
            leading: Icon(
              a.uploadedId == null ? Icons.attach_file : Icons.check_circle,
              color: a.uploadedId == null
                  ? AtolColors.textSecondary
                  : AtolColors.success,
            ),
            title: Text(a.name, maxLines: 2, overflow: TextOverflow.ellipsis),
            subtitle: Text(formatFileSize(a.size)),
            trailing: IconButton(
              tooltip: l.enq_attach_remove,
              constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
              onPressed: locked ? null : () => onRemove(a),
              icon: const Icon(Icons.close),
            ),
          ),
        OutlinedButton.icon(
          onPressed: locked ? null : onPick,
          icon: const Icon(Icons.upload_file),
          label: Text(l.enq_attach_pick),
        ),
        if (error != null)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Semantics(
              liveRegion: true,
              child: Text(
                error!,
                style: t.bodyMedium?.copyWith(color: AtolColors.danger),
              ),
            ),
          ),
      ],
    );
  }
}

/// The warnings of a CONFIRMATION_REQUIRED answer. Pops the reason ('' when
/// only the branches-only note is shown) or null when the user cancels. A
/// similar open enquiry needs a reason of at least 3 letters (the server
/// refuses "Post anyway" without one).
class _ConfirmPostDialog extends StatefulWidget {
  const _ConfirmPostDialog({required this.failure});

  final Failure failure;

  @override
  State<_ConfirmPostDialog> createState() => _ConfirmPostDialogState();
}

class _ConfirmPostDialogState extends State<_ConfirmPostDialog> {
  final _reason = TextEditingController();

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final f = widget.failure;
    final warnings = f.paramList('warnings');
    final dup = duplicatesOf(f);
    final isDuplicate = warnings.contains('DUPLICATE') || dup.items.isNotEmpty;
    final reasonOk = _reason.text.trim().isNotEmpty;
    final t = Theme.of(context).textTheme;
    return AlertDialog(
      title: Text(isDuplicate ? l.enq_duplicate_title : l.enq_confirm_title),
      scrollable: true,
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (isDuplicate) ...[
            Text(l.enq_duplicate_body),
            const SizedBox(height: 8),
            Semantics(
              label: l.enq_duplicate_list,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (final d in dup.items)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 6),
                      child: Text(
                        [
                          d.number,
                          if (d.owner.isNotEmpty)
                            l.enq_duplicate_owner(d.owner),
                        ].join(' - '),
                        style: t.titleSmall,
                      ),
                    ),
                ],
              ),
            ),
            if (dup.hidden > 0) Text(l.enq_duplicate_hidden(dup.hidden)),
            const SizedBox(height: 12),
            TextField(
              controller: _reason,
              maxLength: 300,
              minLines: 2,
              maxLines: 3,
              onChanged: (_) => setState(() {}),
              decoration: InputDecoration(
                labelText: l.enq_duplicate_reason,
                helperText: reasonOk ? null : l.enq_duplicate_reason_short,
              ),
            ),
          ],
          if (warnings.contains('NO_VENDOR_MATCH')) ...[
            const SizedBox(height: 8),
            Text(l.enq_no_vendor_body),
          ],
          if (!isDuplicate && !warnings.contains('NO_VENDOR_MATCH'))
            Text(l.err_confirmation_required),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: Text(l.common_cancel),
        ),
        FilledButton(
          onPressed: isDuplicate && !reasonOk
              ? null
              : () => Navigator.pop(
                  context,
                  isDuplicate ? _reason.text.trim() : '',
                ),
          child: Text(l.enq_post_anyway),
        ),
      ],
    );
  }
}

/// A 56dp tappable field that shows the chosen value (picker opens on tap).
class PickerField extends StatelessWidget {
  const PickerField({
    required this.label,
    required this.icon,
    required this.onTap,
    this.value,
    this.error,
    super.key,
  });

  final String label;
  final IconData icon;
  final String? value;
  final String? error;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final hasValue = value != null && value!.isNotEmpty;
    return Semantics(
      button: true,
      enabled: onTap != null,
      label: hasValue ? '$label: $value' : label,
      excludeSemantics: true,
      onTap: onTap,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 56),
          child: InputDecorator(
            isEmpty: !hasValue,
            decoration: InputDecoration(
              labelText: label,
              prefixIcon: Icon(icon),
              suffixIcon: const Icon(Icons.arrow_drop_down),
              errorText: error,
              errorMaxLines: 2,
              enabled: onTap != null,
            ),
            child: hasValue ? Text(value!, style: t.bodyLarge) : null,
          ),
        ),
      ),
    );
  }
}

class _QtyStepper extends StatelessWidget {
  const _QtyStepper({required this.qty, required this.onChanged});

  final int qty;
  final ValueChanged<int>? onChanged;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Row(
      children: [
        Expanded(
          child: Text(
            l.enq_vehicles_count,
            style: Theme.of(context).textTheme.titleMedium,
          ),
        ),
        IconButton.filledTonal(
          tooltip: l.enq_fewer,
          constraints: const BoxConstraints(minWidth: 56, minHeight: 56),
          onPressed: onChanged == null || qty <= 1
              ? null
              : () => onChanged!(qty - 1),
          icon: const Icon(Icons.remove),
        ),
        SizedBox(
          width: 56,
          child: Semantics(
            liveRegion: true,
            child: Text(
              '$qty',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.headlineSmall,
            ),
          ),
        ),
        IconButton.filledTonal(
          tooltip: l.enq_more,
          constraints: const BoxConstraints(minWidth: 56, minHeight: 56),
          onPressed: onChanged == null || qty >= 50
              ? null
              : () => onChanged!(qty + 1),
          icon: const Icon(Icons.add),
        ),
      ],
    );
  }
}

class _ErrorBanner extends StatelessWidget {
  const _ErrorBanner({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AtolColors.dangerTint,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AtolColors.danger),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.error_outline, color: AtolColors.danger),
          const SizedBox(width: 12),
          Expanded(child: Text(text)),
        ],
      ),
    ),
  );
}

class _PostedView extends StatelessWidget {
  const _PostedView({
    required this.number,
    required this.onDone,
    required this.onAnother,
  });

  final String number;
  final VoidCallback onDone;
  final VoidCallback onAnother;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.check_circle, size: 80, color: AtolColors.success),
            const SizedBox(height: 16),
            Text(
              l.enq_posted_title,
              style: t.titleLarge,
              textAlign: TextAlign.center,
            ),
            if (number.isNotEmpty) ...[
              const SizedBox(height: 8),
              Text(number, style: t.headlineSmall),
            ],
            const SizedBox(height: 24),
            BigButton(label: l.enq_done, icon: Icons.check, onPressed: onDone),
            const SizedBox(height: 12),
            BigButton(
              label: l.enq_post_another,
              icon: Icons.add,
              outlined: true,
              onPressed: onAnother,
            ),
          ],
        ),
      ),
    );
  }
}
