// Pacific Atlantic School Management System — person profile fields.
//
// Optional, non-secret profile information a user can add about themselves
// (birthday, photo, birthplace, current city, education, school history, bio).
// Pure helpers: validate + merge only; identity, role and credentials are never
// touched here.

export const PROFILE_FIELDS = ['birthday', 'photo_url', 'birthplace', 'current_city', 'education', 'school_history', 'bio'];

const MAX_TEXT = 2000;

export function validateProfile(input = {}) {
  const errors = [];
  const value = {};
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  for (const [key, raw] of Object.entries(source)) {
    if (!PROFILE_FIELDS.includes(key)) { errors.push(`unknown profile field: ${key}`); continue; }
    if (raw == null) continue;
    if (typeof raw !== 'string') { errors.push(`${key} must be text`); continue; }
    const text = raw.trim();
    if (key === 'birthday' && text && !/^\d{4}-\d{2}-\d{2}$/.test(text)) errors.push('birthday must be YYYY-MM-DD');
    if (key === 'photo_url' && text && !/^https?:\/\/\S+$/.test(text)) errors.push('photo_url must be an http(s) URL');
    if (text.length > MAX_TEXT) errors.push(`${key} is too long (max ${MAX_TEXT})`);
    value[key] = text;
  }
  return { ok: errors.length === 0, value, errors };
}

/** Merge a validated patch into an existing profile. Invalid patches change nothing. */
export function mergeProfile(existing = {}, patch = {}, { now = () => new Date().toISOString() } = {}) {
  const current = existing && typeof existing === 'object' ? { ...existing } : {};
  const v = validateProfile(patch);
  if (!v.ok) return { ok: false, errors: v.errors, profile: current };
  return { ok: true, errors: [], profile: { ...current, ...v.value, updated_at: now() } };
}
