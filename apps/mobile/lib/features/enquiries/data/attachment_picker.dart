import 'package:atol_mobile/features/enquiries/domain/enquiry_draft.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// A file chosen by the user.
@immutable
class PickedFile {
  const PickedFile({
    required this.name,
    required this.path,
    required this.size,
  });

  final String name;
  final String path;
  final int size;
}

/// Lets the user choose the customer's email or RFQ file. A seam so tests
/// need no platform channel.
// ignore: one_member_abstracts
abstract class AttachmentPicker {
  Future<PickedFile?> pick();
}

/// `file_picker` (08-package-catalog): the Android / iOS system chooser,
/// limited to the allowed types; null when the user backs out.
class SystemAttachmentPicker implements AttachmentPicker {
  const SystemAttachmentPicker();

  @override
  Future<PickedFile?> pick() async {
    final files = await FilePicker.pickFiles(
      type: FileType.custom,
      allowedExtensions: attachmentExtensions,
    );
    if (files.isEmpty) return null;
    final f = files.first;
    final path = f.path;
    if (path == null) return null;
    return PickedFile(name: f.name, path: path, size: await f.length() ?? 0);
  }
}

final attachmentPickerProvider = Provider<AttachmentPicker>(
  (ref) => const SystemAttachmentPicker(),
);
