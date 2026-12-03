import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/features/requirements/domain/vendor_requirement.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';

/// "Mumbai to Delhi" heading used on cards and details.
class RouteHeading extends StatelessWidget {
  const RouteHeading({
    required this.origin,
    required this.destination,
    this.style,
    super.key,
  });

  final String origin;
  final String destination;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Text(
      l.req_route(origin, destination),
      style: style ?? Theme.of(context).textTheme.titleMedium,
    );
  }
}

/// "2 x 32 ft MXL" summary of a line.
String lineSummary(AppLocalizations l, RequirementLine line) =>
    l.req_vehicles_of_type(line.qty, line.vehicleType);

String dateTimeText(BuildContext context, DateTime t) =>
    '${AtolDates.date(t)} ${AtolDates.timeOf(context, t)}';

/// Small secondary line with an icon (loading time, quote deadline).
class MetaLine extends StatelessWidget {
  const MetaLine({required this.icon, required this.text, super.key});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 4),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 20, color: AtolColors.neutral),
        const SizedBox(width: 8),
        Expanded(
          child: Text(text, style: Theme.of(context).textTheme.bodyMedium),
        ),
      ],
    ),
  );
}
