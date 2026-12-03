import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:flutter/material.dart';

/// Per-flavor accent, read by the app-bar ribbon.
@immutable
class FlavorAccent extends ThemeExtension<FlavorAccent> {
  const FlavorAccent(this.color);

  final Color color;

  @override
  FlavorAccent copyWith({Color? color}) => FlavorAccent(color ?? this.color);

  @override
  FlavorAccent lerp(ThemeExtension<FlavorAccent>? other, double t) {
    if (other is! FlavorAccent) return this;
    return FlavorAccent(Color.lerp(color, other.color, t)!);
  }
}

/// Material 3 theme from the ATOL tokens (doc 03 s9). Three flavors share it;
/// only the accent ribbon differs. Partner gets larger text and buttons.
ThemeData atolTheme({required Locale locale, required Flavor flavor}) {
  final partner = flavor.isPartner;
  final hi = locale.languageCode == 'hi';
  final lh = hi ? 1.25 : 1.0; // Devanagari needs more line height
  final family = hi ? 'NotoSansDevanagari' : 'NotoSans';
  const fallback = ['NotoSans', 'NotoSansDevanagari'];
  final bodySize = partner ? 16.0 : 14.0;
  final btnH = partner ? 56.0 : 48.0;

  TextStyle ts(double size, FontWeight w, {double h = 1.4}) => TextStyle(
    fontFamily: family,
    fontFamilyFallback: fallback,
    fontSize: size,
    fontWeight: w,
    height: h * lh,
    color: AtolColors.ink,
    fontFeatures: const [FontFeature.tabularFigures()],
  );

  final scheme = ColorScheme.fromSeed(seedColor: AtolColors.brandBlue).copyWith(
    primary: AtolColors.blue,
    onPrimary: Colors.white,
    primaryContainer: AtolColors.blue100,
    onPrimaryContainer: const Color(0xFF004D73),
    secondary: AtolColors.lime,
    onSecondary: AtolColors.ink,
    secondaryContainer: AtolColors.lime100,
    onSecondaryContainer: const Color(0xFF4A5316),
    tertiary: AtolColors.navy,
    onTertiary: Colors.white,
    error: AtolColors.danger,
    onError: Colors.white,
    errorContainer: AtolColors.dangerTint,
    surface: Colors.white,
    onSurface: AtolColors.ink,
    surfaceContainerHighest: AtolColors.neutralTint,
    outline: AtolColors.border,
    outlineVariant: AtolColors.border,
  );

  OutlineInputBorder ob(Color c, double w) => OutlineInputBorder(
    borderRadius: BorderRadius.circular(10),
    borderSide: BorderSide(color: c, width: w),
  );

  final buttonShape = RoundedRectangleBorder(
    borderRadius: BorderRadius.circular(14),
  );

  return ThemeData(
    colorScheme: scheme,
    scaffoldBackgroundColor: AtolColors.background,
    fontFamily: family,
    fontFamilyFallback: fallback,
    extensions: [FlavorAccent(flavor.accent)],
    textTheme: TextTheme(
      headlineSmall: ts(24, FontWeight.w700),
      titleLarge: ts(20, FontWeight.w700),
      titleMedium: ts(18, FontWeight.w500),
      bodyLarge: ts(bodySize + (partner ? 2 : 0), FontWeight.w500),
      bodyMedium: ts(bodySize, FontWeight.w400),
      bodySmall: ts(14, FontWeight.w400),
      labelLarge: ts(partner ? 18 : 16, FontWeight.w700),
      labelMedium: ts(14, FontWeight.w700),
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: AtolColors.navy,
      foregroundColor: Colors.white,
      centerTitle: true,
      elevation: 0,
      scrolledUnderElevation: 0,
      toolbarHeight: 56,
      titleTextStyle: ts(22, FontWeight.w700).copyWith(color: Colors.white),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: AtolColors.blue,
        foregroundColor: Colors.white,
        disabledBackgroundColor: AtolColors.border,
        minimumSize: Size.fromHeight(btnH),
        shape: buttonShape,
        textStyle: ts(partner ? 18 : 16, FontWeight.w700),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: AtolColors.blue,
        side: const BorderSide(color: AtolColors.blue, width: 1.5),
        minimumSize: Size.fromHeight(btnH),
        shape: buttonShape,
        textStyle: ts(partner ? 18 : 16, FontWeight.w700),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: AtolColors.blue,
        minimumSize: const Size(48, 48),
        textStyle: ts(16, FontWeight.w700),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      contentPadding: EdgeInsets.symmetric(
        horizontal: 16,
        vertical: partner ? 18 : 14,
      ),
      border: ob(AtolColors.border, 1.2),
      enabledBorder: ob(AtolColors.border, 1.2),
      focusedBorder: ob(AtolColors.brandBlue, 2),
      errorBorder: ob(AtolColors.danger, 2),
      focusedErrorBorder: ob(AtolColors.danger, 2),
      labelStyle: ts(16, FontWeight.w500),
      errorStyle: ts(14, FontWeight.w500).copyWith(color: AtolColors.danger),
    ),
    cardTheme: CardThemeData(
      color: Colors.white,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: AtolColors.border),
      ),
    ),
    chipTheme: ChipThemeData(
      shape: const StadiumBorder(),
      side: BorderSide.none,
      labelStyle: ts(14, FontWeight.w700),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: AtolColors.navyDeep,
      contentTextStyle: ts(16, FontWeight.w500).copyWith(color: Colors.white),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
    ),
    dividerTheme: const DividerThemeData(
      color: AtolColors.border,
      thickness: 1,
      space: 1,
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(
      color: AtolColors.brandBlue,
    ),
    // Enforces 48dp targets; never shrinkWrap or compact on mobile.
    materialTapTargetSize: MaterialTapTargetSize.padded,
    visualDensity: VisualDensity.standard,
  );
}
