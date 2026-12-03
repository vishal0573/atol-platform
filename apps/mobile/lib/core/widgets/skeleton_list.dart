import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:skeletonizer/skeletonizer.dart';

/// Loading placeholder for list screens (shimmering card rows).
class SkeletonList extends StatelessWidget {
  const SkeletonList({this.itemCount = 4, super.key});

  final int itemCount;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: AppLocalizations.of(context).common_loading,
      liveRegion: true,
      child: ExcludeSemantics(
        child: Skeletonizer(
          child: ListView.separated(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            padding: const EdgeInsets.all(16),
            itemCount: itemCount,
            separatorBuilder: (_, _) => const SizedBox(height: 12),
            itemBuilder: (_, _) => const Card(
              child: Padding(
                padding: EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Mumbai to Delhi placeholder'),
                    SizedBox(height: 8),
                    Text('Rate and date placeholder text'),
                    SizedBox(height: 12),
                    Bone.button(width: 120, height: 32),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
