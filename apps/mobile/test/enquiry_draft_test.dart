import 'package:atol_mobile/features/enquiries/domain/enquiry_draft.dart';
import 'package:atol_mobile/features/enquiries/domain/enquiry_template.dart';
import 'package:atol_mobile/features/enquiries/domain/pick_option.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  const client = PickOption(id: 'c1', label: 'Shree');
  const from = PickOption(id: 'l1', label: 'Mumbai');
  const to = PickOption(id: 'l2', label: 'Pune');
  const vt = PickOption(id: 'v1', label: '14ft');
  final now = DateTime(2026, 12, 5, 10);

  group('draft rules', () {
    test(
      'a vehicle enquiry needs client, route, vehicle and a future date',
      () {
        final d = EnquiryDraft(
          client: client,
          from: from,
          to: to,
          vehicleType: vt,
          loadingAt: now.add(const Duration(hours: 3)),
        );
        expect(d.complete(now), isTrue);
        expect(d.copyWith(loadingAt: now).complete(now), isFalse); // not future
        expect(d.copyWith(clearLoadingAt: true).complete(now), isFalse);
        expect(const EnquiryDraft().complete(now), isFalse);
      },
    );

    test('an RFQ needs the client and at least one attached file', () {
      const rfq = EnquiryDraft(rfq: true, client: client);
      expect(rfq.missingAttachment, isTrue);
      expect(rfq.complete(now), isFalse);
      final withFile = rfq.copyWith(
        attachments: const [
          DraftAttachment(name: 'a.pdf', path: '/a', size: 9),
        ],
      );
      expect(withFile.missingAttachment, isFalse);
      expect(withFile.complete(now), isTrue);
      expect(const EnquiryDraft(client: client).missingAttachment, isFalse);
    });

    test('survives a save and load, including uploaded file ids', () {
      final d = EnquiryDraft(
        rfq: true,
        client: client,
        remarks: 'Monthly',
        loadingAt: now,
        attachments: const [
          DraftAttachment(name: 'a.pdf', path: '/a', size: 9, uploadedId: 'f1'),
        ],
      );
      final back = EnquiryDraft.decode(d.encode())!;
      expect(back.rfq, isTrue);
      expect(back.client, client);
      expect(back.loadingAt, now);
      expect(back.attachments.single.uploadedId, 'f1');
      expect(EnquiryDraft.decode('not json'), isNull);
      expect(EnquiryDraft.decode(null), isNull);
    });

    test('an empty form is not worth saving', () {
      expect(const EnquiryDraft().isEmpty, isTrue);
      expect(const EnquiryDraft(client: client).isEmpty, isFalse);
    });
  });

  group('copy previous (US-M21-07.2)', () {
    test('copies every field except the date, and never the files', () {
      const t = EnquiryTemplate(
        id: 'e9',
        number: 'ENQ-9',
        status: 'posted',
        type: 'SINGLE',
        client: client,
        from: from,
        to: to,
        vehicleType: vt,
        qty: 3,
        remarks: 'Fragile',
      );
      final d = EnquiryDraft.fromTemplate(t);
      expect(d.client, client);
      expect(d.from, from);
      expect(d.to, to);
      expect(d.vehicleType, vt);
      expect(d.qty, 3);
      expect(d.remarks, 'Fragile');
      expect(d.loadingAt, isNull);
      expect(d.attachments, isEmpty);
      expect(d.copiedFrom, 'ENQ-9');
    });

    test('copying an RFQ gives an RFQ that still needs its own file', () {
      const t = EnquiryTemplate(
        id: 'e8',
        number: 'ENQ-8',
        status: 'posted',
        type: 'RFQ',
        client: client,
        qty: 1,
      );
      final d = EnquiryDraft.fromTemplate(t);
      expect(d.rfq, isTrue);
      expect(d.missingAttachment, isTrue);
    });
  });

  group('attachment rules (25 MB, allowed types)', () {
    test('accepts PDF, Excel, Word, mail and images', () {
      for (final n in [
        'a.pdf',
        'a.XLSX',
        'a.xls',
        'a.docx',
        'a.msg',
        'a.eml',
        'a.JPG',
        'a.png',
      ]) {
        expect(checkAttachment(n, 100), isNull, reason: n);
      }
    });

    test('refuses other types, empty files and files over 25 MB', () {
      expect(checkAttachment('a.exe', 100), AttachmentProblem.type);
      expect(checkAttachment('noext', 100), AttachmentProblem.type);
      expect(checkAttachment('a.pdf', 0), AttachmentProblem.empty);
      expect(checkAttachment('a.pdf', maxAttachmentBytes), isNull);
      expect(
        checkAttachment('a.pdf', maxAttachmentBytes + 1),
        AttachmentProblem.size,
      );
    });

    test('file sizes read well', () {
      expect(formatFileSize(500), '1 KB');
      expect(formatFileSize(2048), '2 KB');
      expect(formatFileSize(3 * 1024 * 1024), '3.0 MB');
    });
  });
}
