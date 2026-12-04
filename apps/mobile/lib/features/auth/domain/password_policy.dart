/// Staff password rule (M12 US-M12-07): 10-128 characters with a lower-case
/// letter, an upper-case letter and a digit. The server checks it again.
enum PasswordProblem { tooShort, tooLong, missingKinds }

PasswordProblem? checkPassword(String p) {
  if (p.length < 10) return PasswordProblem.tooShort;
  if (p.length > 128) return PasswordProblem.tooLong;
  if (!RegExp('[a-z]').hasMatch(p) ||
      !RegExp('[A-Z]').hasMatch(p) ||
      !RegExp('[0-9]').hasMatch(p)) {
    return PasswordProblem.missingKinds;
  }
  return null;
}
