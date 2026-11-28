const COMMON_PASSWORDS = new Set([
  "12345678", "123456789", "password", "password1", "password123", "qwerty123",
  "letmein", "welcome1", "welcome123", "admin123", "iloveyou", "univery123",
  "changeme", "student123", "uniport123"
]);

const SEQUENCES = [
  "0123", "1234", "2345", "3456", "4567", "5678", "6789",
  "9876", "8765", "7654", "6543", "5432", "4321", "3210",
  "abcd", "bcde", "cdef", "defg", "efgh", "fghi", "ghij", "hijk", "ijkl", "jklm", "klmn", "lmno", "mnop", "nopq", "opqr", "pqrs", "qrst", "rstu", "stuv", "tuvw", "uvwx", "vwxy", "wxyz",
  "qwer", "wert", "erty", "asdf", "sdfg", "dfgh", "fghj", "zxcv", "xcvb", "cvbn", "qazw"
];

function containsSequence(value) {
  const normalized = value.toLowerCase().replace(/[^a-z0-9]/gu, "");
  if (SEQUENCES.some((sequence) => normalized.includes(sequence.replace(/\s/gu, "")))) return true;
  let run = 1;
  let direction = 0;
  for (let index = 1; index < normalized.length; index += 1) {
    const previous = normalized.charCodeAt(index - 1);
    const current = normalized.charCodeAt(index);
    const sameKind = /[a-z]/u.test(normalized[index - 1]) === /[a-z]/u.test(normalized[index]);
    const delta = current - previous;
    if (!sameKind || Math.abs(delta) !== 1) {
      run = 1;
      direction = 0;
      continue;
    }
    if (delta === direction) run += 1;
    else { run = 2; direction = delta; }
    if (run >= 4) return true;
  }
  return false;
}

function contextWords(context) {
  const values = [context?.name, context?.email?.split("@")[0]];
  return values.flatMap((value) => String(value || "").toLowerCase().split(/[^a-z0-9]+/))
    .filter((word) => word.length >= 4);
}

export function measurePasswordStrength(value, context = {}) {
  const password = String(value || "");
  const normalized = password.toLowerCase();
  const common = COMMON_PASSWORDS.has(normalized) || COMMON_PASSWORDS.has(normalized.replace(/[^a-z0-9]/g, ""));
  const repeated = /(.)\1{3,}/u.test(password);
  const sequential = containsSequence(normalized);
  const personal = contextWords(context).some((word) => normalized.includes(word));

  const requirements = [
    { key: "length", label: "At least 12 characters", met: password.length >= 12 },
    { key: "uppercase", label: "An uppercase letter", met: /[A-Z]/u.test(password) },
    { key: "lowercase", label: "A lowercase letter", met: /[a-z]/u.test(password) },
    { key: "number", label: "A number", met: /[0-9]/u.test(password) },
    { key: "symbol", label: "A symbol", met: /[^A-Za-z0-9]/u.test(password) },
    { key: "patterns", label: "No common, repeated, or personal patterns", met: password.length > 0 && !common && !repeated && !sequential && !personal }
  ];

  const passed = requirements.filter((item) => item.met).length;
  const varietyBonus = [/[a-z]/u, /[A-Z]/u, /[0-9]/u, /[^A-Za-z0-9]/u].filter((rule) => rule.test(password)).length >= 4 ? 1 : 0;
  const lengthBonus = password.length >= 16 ? 1 : 0;
  const score = Math.max(0, Math.min(6, passed + varietyBonus + lengthBonus - (common || repeated || sequential || personal ? 2 : 0)));
  const label = score <= 1 ? "Very weak" : score <= 2 ? "Weak" : score <= 3 ? "Fair" : score <= 4 ? "Strong" : "Very strong";

  return {
    score,
    label,
    requirements,
    acceptable: requirements.every((item) => item.met),
    issues: { common, repeated, sequential, personal }
  };
}
