import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

/// Every tappable control must be at least 48x48 logical pixels.
void expectTouchTargets(WidgetTester t) {
  final finders = [
    find.byType(FilledButton),
    find.byType(OutlinedButton),
    find.byType(TextButton),
    find.byType(IconButton),
    find.byType(SegmentedButton<String>),
    find.byType(TextFormField),
  ];
  for (final f in finders) {
    for (final e in f.evaluate()) {
      final size = t.getSize(find.byWidget(e.widget).first);

      expect(
        size.height,
        greaterThanOrEqualTo(48),
        reason: '${e.widget.runtimeType} is ${size.height}dp high',
      );
      if (e.widget is! TextFormField) {
        expect(
          size.width,
          greaterThanOrEqualTo(48),
          reason: '${e.widget.runtimeType} is ${size.width}dp wide',
        );
      }
    }
  }
}

/// No paragraph may be cut off (ellipsis / max-lines) at this text scale.
void expectNoTruncation(WidgetTester t) {
  void visit(RenderObject o) {
    if (o.runtimeType.toString().contains('RenderDecoration')) return;
    if (o is RenderParagraph) {
      expect(
        o.didExceedMaxLines,
        isFalse,
        reason: 'Truncated text: "${o.text.toPlainText()}"',
      );
    }
    o.visitChildren(visit);
  }

  visit(t.binding.renderViews.first);
}
