import 'package:flutter/material.dart';

/// ATOL design tokens (docs/design/03-design-system.md s9).
abstract final class AtolColors {
  // Brand (from the logo)
  static const brandBlue = Color(0xFF008CD1);
  static const blue = Color(0xFF0078B4); // actions (AA on white)
  static const blueDark = Color(0xFF006292);
  static const blue50 = Color(0xFFE7F6FE);
  static const blue100 = Color(0xFFCAECFC);
  static const blue200 = Color(0xFF9EDCFA);
  static const lime = Color(0xFFB5CC3A);
  static const limeDark = Color(0xFF7A9A1E);
  static const limeText = Color(0xFF65721E);
  static const lime50 = Color(0xFFF7F9EB);
  static const lime100 = Color(0xFFEDF2D4);
  static const ink = Color(0xFF292927);
  static const navy = Color(0xFF245484);
  static const navyDeep = Color(0xFF0F2742);

  // Semantic
  static const success = Color(0xFF1A7F46);
  static const successTint = Color(0xFFDDF2E5);
  static const warning = Color(0xFFE39B2D);
  static const warningTint = Color(0xFFFFF1D6);
  static const warningText = Color(0xFF7A4A00);
  static const danger = Color(0xFFC62F2F);
  static const dangerTint = Color(0xFFFBE4E4);
  static const neutral = Color(0xFF5B6B7F);
  static const neutralTint = Color(0xFFEEF2F6);

  // Surfaces
  static const border = Color(0xFFD5DCE4);
  static const background = Color(0xFFF6F8FA);
  static const hint = Color(0xFF5B6B7F);
  static const textSecondary = Color(0xFF3F4E5F);
}
