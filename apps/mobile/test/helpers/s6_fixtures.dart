// Payloads shaped exactly like the NestJS presenters of Sprint 6:
// ScorecardsService.mine / leaderboard, AnnouncementsService.feed / get /
// markRead, HelpService.videos / currentTour / helpdesk / finishTour and
// MapsPointsService.points. The Hindi texts are what the API sends when the
// signed-in person's language is `hi` (it picks `titleHi` / `bodyHi`).
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/features/announcements/data/announcements_providers.dart';
import 'package:atol_mobile/features/announcements/data/announcements_repository.dart';
import 'package:atol_mobile/features/fleet/data/fleet_providers.dart';
import 'package:atol_mobile/features/fleet/data/fleet_repository.dart';
import 'package:atol_mobile/features/geo/data/map_providers.dart';
import 'package:atol_mobile/features/geo/data/map_repository.dart';
import 'package:atol_mobile/features/help/data/help_providers.dart';
import 'package:atol_mobile/features/help/data/help_repository.dart';
import 'package:atol_mobile/features/scorecard/data/scorecard_providers.dart';
import 'package:atol_mobile/features/scorecard/data/scorecard_repository.dart';
import 'package:flutter_riverpod/misc.dart' show Override;

import 's5_fixtures.dart';

/// `GET /scorecards/me` for a ranked partner.
Map<String, dynamic> myScoreJson({bool ranked = true, bool noQuotes = false}) =>
    {
      'period': {'type': 'MONTH', 'start': '2026-12-01', 'end': '2026-12-31'},
      'score': ranked ? 72.5 : null,
      'rank': ranked ? 3 : null,
      'asOf': ranked ? '2026-12-04T20:30:00.000Z' : null,
      'quotedPct': noQuotes ? null : 83.3,
      'medianResponseSec': noQuotes ? null : 1260,
      'reliabilityPct': noQuotes ? null : 91.7,
      'trips': ranked ? 12 : 2,
    };

Map<String, dynamic> _row(int rank, String firm, double score, int trips) => {
  'rank': rank,
  'vendorId': 'v$rank',
  'firm': firm,
  'score': score,
  'trips': trips,
  'components': {'response': 80.0, 'price': 70.5, 'reliability': 90.0},
};

/// `GET /leaderboard/vendors` as a partner sees it (`own` present).
Map<String, dynamic> leaderboardJson({bool ranked = true}) => {
  'month': '2026-11',
  'minTrips': 5,
  'asOf': '2026-12-01T20:30:00.000Z',
  'source': 'SNAPSHOT',
  'top': [
    _row(1, 'Sharma Logistics', 91.2, 48),
    _row(2, 'Kumar Roadlines', 88.4, 40),
    _row(3, 'Shree Transport', 72.5, 12),
  ],
  'own': ranked
      ? {'ranked': true, ..._row(3, 'Shree Transport', 72.5, 12), 'minTrips': 5}
      : {'ranked': false, 'rank': null, 'trips': 2, 'minTrips': 5},
  'notRankedCount': 4,
};

Map<String, dynamic> _ann(
  String id,
  String title, {
  bool read = false,
  bool requireRead = false,
  bool attachment = false,
}) => {
  'id': id,
  'title': title,
  'publishedAt': '2026-12-03T05:30:00.000Z',
  'requireRead': requireRead,
  'hasAttachment': attachment,
  'read': read,
};

/// `GET /announcements`; Hindi titles when [hindi].
Map<String, dynamic> announcementFeedJson({bool hindi = false}) => {
  'data': [
    _ann(
      'a1',
      hindi ? 'सर्दियों में नई बुकिंग का समय' : 'New booking hours for winter',
      requireRead: true,
    ),
    _ann(
      'a2',
      hindi ? 'GST रिटर्न की याद दिलाना' : 'GST return reminder',
      attachment: true,
    ),
    _ann('a3', hindi ? 'दिवाली की छुट्टी' : 'Diwali holiday', read: true),
  ],
  'meta': {
    'page': 1,
    'pageSize': 50,
    'total': 3,
    'totalPages': 1,
    'unreadCount': 2,
  },
};

/// `GET /announcements/:id`.
Map<String, dynamic> announcementDetailJson(
  String id, {
  bool hindi = false,
  bool read = false,
  bool attachment = false,
}) => {
  ..._ann(
    id,
    hindi ? 'सर्दियों में नई बुकिंग का समय' : 'New booking hours for winter',
    read: read,
    requireRead: true,
    attachment: attachment,
  ),
  'status': 'PUBLISHED',
  'expiresAt': null,
  'body': hindi
      ? 'दिसंबर से बुकिंग सुबह 8 बजे से रात 8 बजे तक खुली रहेगी। '
            'कृपया इसी समय के बीच कोटेशन भेजें।'
      : 'From December, bookings are open from 8 am to 8 pm. '
            'Please send your quotes within these hours.',
};

/// `GET /help-videos`.
Map<String, dynamic> helpVideosJson() => {
  'data': [
    {
      'id': 'hv1',
      'screenKey': 'V-P-02',
      'language': 'HI',
      'title': '1 मिनट में कोटेशन भेजें',
      'url': 'https://videos.example.com/p02.mp4',
      'hasFile': false,
      'isActive': true,
    },
    {
      'id': 'hv2',
      'screenKey': 'V-P-04',
      'language': 'EN',
      'title': 'What if there is no internet',
      'url': null,
      'hasFile': true,
      'isActive': true,
    },
  ],
};

/// `GET /help/tour?app=...`.
Map<String, dynamic> tourJson({
  bool hindi = false,
  bool show = true,
  bool seen = false,
}) => {
  'tour': {
    'code': 'tour.partner.v1',
    'version': 1,
    'seen': seen,
    'status': null,
    'show': show,
    'steps': [
      {
        'n': 1,
        'screen': 'P-DSH-01',
        'text': hindi
            ? 'यहाँ ATOL की नई रिक्वायरमेंट आती हैं। कार्ड दबाकर खोलें।'
            : 'New ATOL requirements come here. Tap a card to open it.',
      },
      {
        'n': 2,
        'screen': 'P-QUO-02',
        'text': hindi
            ? 'रेट अंकों में लिखें, या माइक दबाकर बोलें।'
            : 'Type the rate in numbers, or tap the mic and speak.',
      },
      {
        'n': 3,
        'screen': 'Bottom bar',
        'text': hindi
            ? 'मदद के लिए Profile में कॉल बटन है।'
            : 'Help and call are in Profile.',
      },
    ],
    'helpdeskPhone': '9811100001',
  },
};

Map<String, dynamic> _spot(String name, double lat, double lng) => {
  'name': name,
  'lat': lat,
  'lng': lng,
};

/// `GET /geo/map-points`.
Map<String, dynamic> mapPointsJson() => {
  'vendors': [
    {
      'id': 'v1',
      'firm': 'Kumar Roadlines',
      'type': 'BROKER',
      'score': 82.5,
      'branchId': 'b1',
      'location': 'Pune',
      'lat': 18.5204,
      'lng': 73.8567,
    },
    {
      'id': 'v2',
      'firm': 'Shree Transport',
      'type': 'OWNER',
      'score': null,
      'branchId': 'b1',
      'location': 'Nashik',
      'lat': 19.9975,
      'lng': 73.7898,
    },
    {
      'id': 'v3',
      'firm': 'Delhi Carriers',
      'type': 'BROKER_OWNER',
      'score': 70.0,
      'branchId': 'b2',
      'location': 'Delhi',
      'lat': 28.6139,
      'lng': 77.2090,
    },
  ],
  'requirements': [
    {
      'kind': 'PLACEMENT',
      'id': 'pl1',
      'number': 'PL-1042',
      'status': 'POSTED',
      'branchId': 'b1',
      'origin': _spot('Pune', 18.5204, 73.8567),
      'destination': _spot('Bengaluru', 12.9716, 77.5946),
    },
    {
      'kind': 'ENQUIRY',
      'id': 'en1',
      'number': 'EN-2081',
      'status': 'QUOTING',
      'branchId': 'b1',
      'origin': _spot('Mumbai', 19.076, 72.8777),
      'destination': _spot('Delhi', 28.6139, 77.209),
    },
  ],
  'notOnMap': [
    {'kind': 'VENDOR', 'id': 'v9', 'label': 'No Base Carriers'},
  ],
};

/// `GET /fleet/own`: two free vehicles in Pune, one on a trip, one in Nashik.
Map<String, dynamic> fleetJson() {
  Map<String, dynamic> v(String id, String reg, String status, String place) =>
      {
        'id': id,
        'regNo': reg,
        'vehicleType': {'name': '32 ft MXL'},
        'status': status,
        'effectiveStatus': status,
        'currentLocation': {'id': 'l-$place', 'name': place},
        'stale': false,
        'lastUpdatedAt': '2026-12-03T05:30:00.000Z',
      };
  return {
    'data': [
      v('f1', 'MH12 AB 1234', 'AVAILABLE', 'Pune'),
      v('f2', 'MH12 CD 5678', 'AVAILABLE', 'Pune'),
      v('f3', 'MH14 EF 9012', 'ON_TRIP', 'Pune'),
      v('f4', 'MH15 GH 3456', 'AVAILABLE', 'Nashik'),
    ],
  };
}

/// Repositories of every Sprint 6 feature over [e] (flavor decides the tour).
List<Override> s6Overrides(S5Env e, {String app = 'partner'}) => [
  scorecardRepositoryProvider.overrideWithValue(
    ScorecardRepository(dio: e.dio, cache: e.cache),
  ),
  announcementsRepositoryProvider.overrideWithValue(
    AnnouncementsRepository(dio: e.dio, cache: e.cache, submitter: e.submitter),
  ),
  helpRepositoryProvider.overrideWith(
    (ref) => HelpRepository(
      dio: e.dio,
      cache: e.cache,
      submitter: e.submitter,
      prefs: ref.watch(sharedPreferencesProvider),
      app: app,
    ),
  ),
  fleetRepositoryProvider.overrideWithValue(
    FleetRepository(dio: e.dio, cache: e.cache, submitter: e.submitter),
  ),
  mapRepositoryProvider.overrideWithValue(
    MapRepository(dio: e.dio, cache: e.cache),
  ),
];
