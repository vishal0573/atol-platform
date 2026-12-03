/// Turns what a person says into rupees, and back into words for the echo
/// under the rate field.
///
/// The speech engine (hi-IN or en-IN) may answer with digits ("15000",
/// "1,25,000", "१५०००"), English words ("fifteen thousand"), Hindi words
/// ("पंद्रह हज़ार", "सवा लाख", "डेढ़ हज़ार") or a mix ("15 हज़ार", "1.5 lakh").
/// Everything is parsed here; no package does this for Indian number words.
library;

String _norm(String s) {
  // Remove nukta, map chandrabindu to anusvara and "ऱ"-style variants so
  // "हज़ार" == "हजार", "पाँच" == "पांच", "करोड़" == "करोड".
  return s
      .replaceAll('़', '')
      .replaceAll('ँ', 'ं')
      .replaceAll('ऩ', 'न')
      .replaceAll('ऱ', 'र')
      .replaceAll('ऴ', 'ळ')
      .toLowerCase();
}

/// Hindi 0-99, several spellings per number (index = value).
const List<List<String>> _hiUnits = [
  ['शून्य', 'ज़ीरो', 'जीरो'],
  ['एक'],
  ['दो'],
  ['तीन'],
  ['चार'],
  ['पाँच', 'पांच'],
  ['छह', 'छः', 'छ:', 'छे', 'छ'],
  ['सात'],
  ['आठ'],
  ['नौ'],
  ['दस'],
  ['ग्यारह'],
  ['बारह'],
  ['तेरह'],
  ['चौदह'],
  ['पंद्रह', 'पन्द्रह', 'पंदरह'],
  ['सोलह'],
  ['सत्रह'],
  ['अठारह', 'अट्ठारह'],
  ['उन्नीस'],
  ['बीस'],
  ['इक्कीस'],
  ['बाईस'],
  ['तेईस'],
  ['चौबीस'],
  ['पच्चीस'],
  ['छब्बीस'],
  ['सत्ताईस'],
  ['अट्ठाईस', 'अठाईस'],
  ['उनतीस', 'उन्तीस'],
  ['तीस'],
  ['इकतीस', 'इकत्तीस'],
  ['बत्तीस'],
  ['तैंतीस', 'तेंतीस'],
  ['चौंतीस', 'चौतीस'],
  ['पैंतीस', 'पैतीस'],
  ['छत्तीस'],
  ['सैंतीस', 'सैतीस'],
  ['अड़तीस', 'अड़तीस'],
  ['उनतालीस', 'उन्तालीस', 'उनचालीस'],
  ['चालीस'],
  ['इकतालीस'],
  ['बयालीस'],
  ['तैंतालीस', 'तेंतालीस'],
  ['चौवालीस', 'चवालीस', 'चौंवालीस'],
  ['पैंतालीस', 'पैतालीस'],
  ['छियालीस'],
  ['सैंतालीस', 'सैतालीस'],
  ['अड़तालीस', 'अड़तालिस'],
  ['उनचास'],
  ['पचास'],
  ['इक्यावन'],
  ['बावन'],
  ['तिरपन', 'तिरेपन', 'तिरेपन'],
  ['चौवन', 'चउवन'],
  ['पचपन'],
  ['छप्पन'],
  ['सत्तावन'],
  ['अट्ठावन', 'अठावन'],
  ['उनसठ'],
  ['साठ'],
  ['इकसठ'],
  ['बासठ'],
  ['तिरसठ', 'तिरेसठ'],
  ['चौंसठ', 'चौसठ'],
  ['पैंसठ', 'पैसठ'],
  ['छियासठ'],
  ['सड़सठ', 'सरसठ'],
  ['अड़सठ'],
  ['उनहत्तर', 'उनसत्तर'],
  ['सत्तर'],
  ['इकहत्तर'],
  ['बहत्तर'],
  ['तिहत्तर'],
  ['चौहत्तर'],
  ['पचहत्तर'],
  ['छिहत्तर'],
  ['सतहत्तर'],
  ['अठहत्तर'],
  ['उन्यासी', 'उनासी', 'उन्नासी'],
  ['अस्सी'],
  ['इक्यासी'],
  ['बयासी'],
  ['तिरासी'],
  ['चौरासी'],
  ['पचासी'],
  ['छियासी'],
  ['सतासी'],
  ['अट्ठासी', 'अठासी'],
  ['नवासी'],
  ['नब्बे'],
  ['इक्यानवे', 'इक्यानबे'],
  ['बानवे', 'बानबे'],
  ['तिरानवे', 'तिरानबे'],
  ['चौरानवे', 'चौरानबे'],
  ['पंचानवे', 'पचानवे'],
  ['छियानवे', 'छियानबे'],
  ['सत्तानवे', 'सत्तानबे'],
  ['अट्ठानवे', 'अठानवे'],
  ['निन्यानवे', 'निन्यानबे'],
];

const List<String> _enUnits = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];

const List<String> _enTens = [
  '',
  '',
  'twenty',
  'thirty',
  'forty',
  'fifty',
  'sixty',
  'seventy',
  'eighty',
  'ninety',
];

/// Value of every small number word (0-99), normalised.
final Map<String, int> _small = () {
  final m = <String, int>{};
  for (var i = 0; i < _hiUnits.length; i++) {
    for (final w in _hiUnits[i]) {
      m[_norm(w)] = i;
    }
  }
  for (var i = 0; i < _enUnits.length; i++) {
    m[_enUnits[i]] = i;
  }
  for (var i = 2; i < 10; i++) {
    m[_enTens[i]] = i * 10;
  }
  m['fourty'] = 40;
  return m;
}();

/// Multiplier words: value of 100, 1000, 1 lakh, 1 crore.
final Map<String, int> _multipliers = {
  for (final w in ['सौ', 'सो', 'hundred', 'sau']) _norm(w): 100,
  for (final w in ['हज़ार', 'हजार', 'thousand', 'hazaar', 'hazar', 'hajar'])
    _norm(w): 1000,
  for (final w in ['लाख', 'लाख़', 'lakh', 'lakhs', 'lac', 'lacs', 'laakh'])
    _norm(w): 100000,
  for (final w in ['करोड़', 'करोड', 'crore', 'crores', 'karod'])
    _norm(w): 10000000,
};

/// "Fractions" said before a multiplier: डेढ़ हज़ार = 1.5 thousand.
final Map<String, double> _fractions = {
  _norm('डेढ़'): 1.5,
  _norm('डेढ'): 1.5,
  _norm('ढाई'): 2.5,
  _norm('अढ़ाई'): 2.5,
  _norm('सवा'): 1.25,
  'dedh': 1.5,
  'dhai': 2.5,
  'sawa': 1.25,
};

final RegExp _splitter = RegExp('[^0-9०-९.ऀ-ॿ A-Za-z]');

String _asciiDigits(String s) {
  final b = StringBuffer();
  for (final r in s.runes) {
    if (r >= 0x0966 && r <= 0x096F) {
      b.writeCharCode(0x30 + (r - 0x0966));
    } else {
      b.writeCharCode(r);
    }
  }
  return b.toString();
}

/// Rupees said in [spoken], or null when no amount can be found.
///
/// Examples: "पंद्रह हज़ार" 15000; "fifteen thousand five hundred" 15500;
/// "सवा लाख" 125000; "1.5 lakh" 150000; "साढ़े तीन हज़ार" 3500; "15,000" 15000.
int? parseSpokenRupees(String spoken) {
  // "1,25,000": drop thousands separators between digits.
  var s = _asciiDigits(spoken).replaceAllMapped(
    RegExp(r'(?<=\d),(?=\d)'),
    (_) => '',
  );
  s = s.replaceAll(_splitter, ' ');
  final tokens = s
      .split(RegExp(r'\s+'))
      .where((t) => t.isNotEmpty)
      .map(_norm)
      .toList();

  var total = 0.0;
  var current = 0.0;
  var sawNumber = false;
  var pendingFraction = 0.0; // from डेढ़ / ढाई / सवा
  var halfMore = false; // साढ़े X means X + 0.5

  void applyMultiplier(int m) {
    var base = current;
    if (pendingFraction > 0) {
      base = pendingFraction;
    } else if (halfMore) {
      base = current + 0.5;
    } else if (base == 0) {
      base = 1;
    }
    pendingFraction = 0;
    halfMore = false;
    if (m == 100) {
      current = base * 100;
    } else {
      total += base * m;
      current = 0;
    }
  }

  for (final t in tokens) {
    final asNumber = double.tryParse(t);
    if (asNumber != null) {
      // A bare number after a bigger-unit fraction word is ignored; digits add.
      current += asNumber;
      sawNumber = true;
    } else if (_small.containsKey(t)) {
      current += _small[t]!;
      sawNumber = true;
    } else if (_multipliers.containsKey(t)) {
      applyMultiplier(_multipliers[t]!);
      sawNumber = true;
    } else if (_fractions.containsKey(t)) {
      pendingFraction = _fractions[t]!;
      sawNumber = true;
    } else if (t == _norm('साढ़े') || t == _norm('साढे') || t == 'sadhe') {
      halfMore = true;
      sawNumber = true;
    }
  }
  if (!sawNumber) return null;
  if (pendingFraction > 0) current += pendingFraction;
  final result = (total + current).round();
  return result > 0 ? result : null;
}

/// The amount in words for the echo under the rate field (no "rupees").
String rupeesInWords(int rupees, {required bool hindi}) {
  if (rupees <= 0) return '';
  if (hindi) return _hindiWords(rupees);
  return _englishWords(rupees);
}

String _englishUnder100(int n) {
  if (n < 20) return _enUnits[n];
  final t = _enTens[n ~/ 10];
  return n % 10 == 0 ? t : '$t ${_enUnits[n % 10]}';
}

String _englishWords(int n) {
  final parts = <String>[];
  var rest = n;
  void take(int unit, String name) {
    if (rest >= unit) {
      final q = rest ~/ unit;
      rest %= unit;
      parts.add('${_englishWords(q)} $name');
    }
  }

  take(10000000, 'crore');
  take(100000, 'lakh');
  take(1000, 'thousand');
  take(100, 'hundred');
  if (rest > 0) parts.add(_englishUnder100(rest));
  return parts.join(' ');
}

String _hindiWords(int n) {
  final parts = <String>[];
  var rest = n;
  void take(int unit, String name) {
    if (rest >= unit) {
      final q = rest ~/ unit;
      rest %= unit;
      parts.add('${_hindiWords(q)} $name');
    }
  }

  take(10000000, 'करोड़');
  take(100000, 'लाख');
  take(1000, 'हज़ार');
  take(100, 'सौ');
  if (rest > 0) parts.add(_hiUnits[rest].first);
  return parts.join(' ');
}
