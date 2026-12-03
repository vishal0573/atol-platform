import 'package:flutter/material.dart';

/// The ten semantic status colours (doc 03 s2.1). Each carries the solid
/// (icon/border), tint (background) and text-on-tint colours.
enum StatusColor {
  blue(Color(0xFF0078B4), Color(0xFFE1F1FA), Color(0xFF004D73)),
  green(Color(0xFF1A7F46), Color(0xFFDDF2E5), Color(0xFF14633A)),
  amber(Color(0xFFE39B2D), Color(0xFFFFF1D6), Color(0xFF7A4A00)),
  red(Color(0xFFC62F2F), Color(0xFFFBE4E4), Color(0xFF8E1F1F)),
  grey(Color(0xFF5B6B7F), Color(0xFFEEF2F6), Color(0xFF3F4E5F)),
  indigo(Color(0xFF5B4BC4), Color(0xFFECE9FB), Color(0xFF3D2F9A)),
  teal(Color(0xFF0B7F8C), Color(0xFFDDF2F4), Color(0xFF075A64)),
  yellow(Color(0xFFF2C200), Color(0xFFFFF7CC), Color(0xFF6B5400)),
  orange(Color(0xFFE8730C), Color(0xFFFFE9D6), Color(0xFF8A3F00)),
  darkRed(Color(0xFF7F1D1D), Color(0xFFF3D9D9), Color(0xFF7F1D1D));

  const StatusColor(this.solid, this.tint, this.text);

  final Color solid;
  final Color tint;
  final Color text;
}

/// One row of the master status table.
@immutable
class StatusToken {
  const StatusToken({
    required this.en,
    required this.hi,
    required this.color,
    required this.icon,
  });

  final String en;
  final String hi;
  final StatusColor color;
  final IconData icon;

  String label(String languageCode) => languageCode == 'hi' ? hi : en;
}
