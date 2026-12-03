import 'package:atol_mobile/core/widgets/language_switch.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/features/auth/presentation/session_notice_banner.dart';
import 'package:flutter/material.dart';

/// Shared frame for auth screens: logo, language switch, scrollable body
/// (keyboard- and 130%-text-safe).
class AuthScaffold extends StatelessWidget {
  const AuthScaffold({
    required this.title,
    required this.children,
    this.showBack = false,
    super.key,
  });

  final String title;
  final List<Widget> children;
  final bool showBack;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: showBack ? AppBar(title: Text(title)) : null,
      // Material ancestor needed by Pinput and ink effects.
      body: Material(
        color: Colors.transparent,
        child: SafeArea(
          child: Column(
            children: [
              const OfflineBanner(),
              Expanded(
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 480),
                    child: ListView(
                      padding: const EdgeInsets.all(24),
                      children: [
                        const SessionNoticeBanner(),
                        const Align(
                          alignment: Alignment.centerRight,
                          child: LanguageSwitch(),
                        ),
                        const SizedBox(height: 16),
                        Semantics(
                          image: true,
                          label: 'ATOL',
                          child: Image.asset(
                            'assets/brand/atol-logo.png',
                            height: 96,
                            fit: BoxFit.contain,
                            errorBuilder: (_, _, _) =>
                                const SizedBox(height: 96),
                          ),
                        ),
                        const SizedBox(height: 24),
                        if (!showBack)
                          Text(
                            title,
                            style: Theme.of(context).textTheme.headlineSmall,
                            textAlign: TextAlign.center,
                          ),
                        ...children,
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
