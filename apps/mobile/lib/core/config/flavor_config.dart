import 'package:flutter/material.dart';

/// The three apps built from this one code base.
enum Flavor {
  partner(
    appName: 'ATOL Partner',
    key: 'partner',
    accent: Color(0xFF7A9A1E), // lime (dark) - truck / vendor motif
    defaultLanguage: 'hi',
  ),
  team(
    appName: 'ATOL Team',
    key: 'team',
    accent: Color(0xFF0B7F8C), // teal
    defaultLanguage: 'en',
  ),
  management(
    appName: 'ATOL Management',
    key: 'management',
    accent: Color(0xFF5B4BC4), // indigo
    defaultLanguage: 'en',
  );

  const Flavor({
    required this.appName,
    required this.key,
    required this.accent,
    required this.defaultLanguage,
  });

  final String appName;

  /// Value sent in the `X-App-Flavor` header.
  final String key;

  /// Per-flavor accent (app-bar ribbon, small highlights).
  final Color accent;
  final String defaultLanguage;

  /// Partner users are low-literacy: larger text and buttons (doc 03 s9).
  bool get isPartner => this == Flavor.partner;

  /// Partners sign in with a mobile OTP; staff use a password.
  bool get usesOtpLogin => this == Flavor.partner;
}

/// Runtime configuration for one flavor.
@immutable
class FlavorConfig {
  const FlavorConfig({
    required this.flavor,
    required this.apiBaseUrl,
    required this.env,
  });

  final Flavor flavor;
  final String apiBaseUrl;
  final String env;

  String get appName => flavor.appName;
  bool get isProd => env == 'prod';
}
