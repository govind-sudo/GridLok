const RESERVED_HANDLES = new Set([
  'admin',
  'administrator',
  'root',
  'system',
  'moderator',
  'mod',
  'gridlok',
  'support',
  'staff',
  'bot',
  'gridbot',
  'api',
  'auth',
  'null',
  'undefined',
]);

const PROFANITY_TERMS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'cunt',
  'dick',
  'pussy',
  'whore',
  'slut',
  'nigger',
  'nigga',
  'faggot',
  'fag',
  'retard',
  'nazi',
  'hitler',
  'rape',
  'porn',
  'cock',
];

export const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;

function normalizeLeetspeak(input = '') {
  return String(input)
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/[@$]/g, (m) => (m === '@' ? 'a' : 's'))
    .replace(/[^a-z]/g, '');
}

export function containsProfanity(value = '') {
  const lower = String(value).toLowerCase();
  const normalized = normalizeLeetspeak(value);
  return PROFANITY_TERMS.some(
    (term) => lower.includes(term) || normalized.includes(term)
  );
}

export function validateUsernameRules(username = '') {
  const trimmed = String(username || '').trim();
  if (!USERNAME_REGEX.test(trimmed)) {
    return 'Username must be 3-20 characters using only letters, numbers, and underscores';
  }
  const lower = trimmed.toLowerCase();
  if (RESERVED_HANDLES.has(lower)) {
    return 'That username is reserved';
  }
  if (containsProfanity(trimmed)) {
    return 'Username contains disallowed language';
  }
  return null;
}

export function validateAvatarDisplayName(avatarNameOrId = '') {
  if (containsProfanity(avatarNameOrId)) {
    return 'Avatar selection or name contains disallowed language';
  }
  return null;
}
