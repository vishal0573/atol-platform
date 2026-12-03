import 'package:flutter/foundation.dart';

/// One choice in a searchable picker (client, location, vehicle type).
@immutable
class PickOption {
  const PickOption({required this.id, required this.label, this.subtitle});

  final String id;
  final String label;

  /// For example the state of a location, or the alias that matched.
  final String? subtitle;

  @override
  bool operator ==(Object other) => other is PickOption && other.id == id;

  @override
  int get hashCode => id.hashCode;
}
