/**
 * passwordHashUtil.ts
 * =========================================================================
 * Phase 1 Security Utility:
 * - Hashes user/customer passcodes using salted SHA-256 (`jam_sha256_v1:<hex>`)
 *   before persisting to Firestore or local offline caches.
 * - Supports 100% backwards-compatible verification for existing legacy accounts
 *   that still carry plaintext password fields, flagging them for transparent
 *   one-way migration to `passwordHash` upon successful sign-in without breaking
 *   any Owner, Employee, or Customer account (online or offline).
 */

const HASH_PREFIX = 'jam_sha256_v1:';
const STATIC_PEPPER = 'JAM_SYSTEM_PRO_2026_SALT_V1';

/**
 * Converts Eastern-Arabic (٠-٩) and Persian (۰-۹) digits to standard ASCII digits (0-9)
 * so passwords and phone numbers typed on Arabic or English keyboards are treated identically.
 */
export function normalizeArabicDigits(input: string): string {
  return String(input || '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
}

/**
 * Pure-JS SHA-256 fallback for offline/non-HTTPS WebView contexts where crypto.subtle is unavailable.
 */
function sha256PureJs(ascii: string): string {
  const rightRotate = (value: number, amount: number) => (value >>> amount) | (value << (32 - amount));
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';

  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;

  const isComposite: Record<number, number> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = candidate;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  ascii += '\x80';
  while ((ascii.length % 64) - 56) ascii += '\x00';
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];

      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);

      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

function encodeUtf8ToLatin1(input: string): string {
  try {
    return unescape(encodeURIComponent(input));
  } catch {
    return input;
  }
}

function normalizeSalt(saltKey?: string): string {
  return String(saltKey || '')
    .trim()
    .toLowerCase()
    .replace(/[\s\-\(\)\+]/g, '');
}

/**
 * Generates a salted SHA-256 hash (`jam_sha256_v1:<hex>`).
 * Works reliably in Web, Capacitor APK, Electron EXE, and Offline modes.
 */
export async function hashSecretPin(secret: string, saltKey = ''): Promise<string> {
  const cleanSecret = normalizeArabicDigits(String(secret || '').trim());
  if (!cleanSecret) return '';
  if (cleanSecret.startsWith(HASH_PREFIX)) return cleanSecret;

  const normalizedSalt = normalizeSalt(saltKey);
  const material = `${STATIC_PEPPER}|${normalizedSalt}|${cleanSecret}`;

  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      const bytes = new TextEncoder().encode(material);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return `${HASH_PREFIX}${hex}`;
    }
  } catch {}

  return `${HASH_PREFIX}${sha256PureJs(encodeUtf8ToLatin1(material))}`;
}

export function isHashedSecret(value: unknown): boolean {
  return typeof value === 'string' && value.startsWith(HASH_PREFIX) && value.length >= HASH_PREFIX.length + 32;
}

/**
 * Verifies a user-entered secret/PIN against a Firestore or local cached record.
 * Supports BOTH:
 * 1. New salted SHA-256 hashes (`passwordHash`, `pinHash`)
 * 2. Existing legacy records (transparently marks `needsHashMigration: true` so the caller can upgrade them)
 */
export async function verifySecretAgainstRecord(
  enteredSecret: string,
  record: Record<string, any> | null | undefined,
  saltCandidates: string[] = []
): Promise<{ matched: boolean; needsHashMigration: boolean; computedHash: string }> {
  const entered = normalizeArabicDigits(String(enteredSecret || '').trim());
  if (!entered || !record) {
    return { matched: false, needsHashMigration: false, computedHash: '' };
  }

  const derivedSalts = Array.from(
    new Set(
      [
        ...saltCandidates,
        record.phone,
        record.customerPhone,
        record.username,
        record.prefixedUsername,
        record.uid,
        ''
      ]
        .filter((s) => s !== undefined && s !== null)
        .map((s) => normalizeSalt(String(s)))
    )
  );

  const primarySalt = derivedSalts[0] || '';
  const primaryHash = await hashSecretPin(entered, primarySalt);

  // 1. Check hashed fields first (preferred secure path)
  const storedHashes = [record.passwordHash, record.pinHash, record.secretHash]
    .filter((v) => isHashedSecret(v))
    .map((v) => String(v));

  if (storedHashes.length > 0) {
    for (const salt of derivedSalts) {
      const candidateHash = salt === primarySalt ? primaryHash : await hashSecretPin(entered, salt);
      if (storedHashes.includes(candidateHash)) {
        // If legacy plaintext fields still linger alongside hash, flag migration cleanup
        const hasLegacyPlaintext = Boolean(
          record.password || record.currentPassword || record.customerPassword || record.portalPassword
        );
        return { matched: true, needsHashMigration: hasLegacyPlaintext, computedHash: candidateHash };
      }
    }
  }

  // 2. Backwards-compatible legacy verification (never breaks existing Owner/Employee/Customer accounts)
  const legacyCandidates = [
    record.password,
    record.currentPassword,
    !isHashedSecret(record.passwordHash) ? record.passwordHash : '',
    record.customerPassword,
    record.portalPassword,
    record.pin,
    record.code,
    record.activationCode,
    record.vipCode
  ]
    .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
    .map((v) => String(v).trim());

  if (legacyCandidates.includes(entered)) {
    return { matched: true, needsHashMigration: true, computedHash: primaryHash };
  }

  return { matched: false, needsHashMigration: false, computedHash: primaryHash };
}

/**
 * Checks whether a record carries any stored password/PIN/hash credential.
 */
export function recordHasCredential(record: Record<string, any> | null | undefined): boolean {
  if (!record) return false;
  return [
    record.passwordHash,
    record.pinHash,
    record.password,
    record.currentPassword,
    record.customerPassword,
    record.portalPassword,
    record.pin,
    record.code,
    record.activationCode,
    record.vipCode
  ].some((v) => v !== undefined && v !== null && String(v).trim() !== '');
}

/**
 * Strips plaintext password keys from any payload object before writing to Firestore/localStorage.
 */
export function stripPlaintextPasswordFields<T extends Record<string, any>>(payload: T): T {
  const clean: Record<string, any> = { ...payload };
  delete clean.password;
  delete clean.currentPassword;
  delete clean.customerPassword;
  delete clean.portalPassword;
  delete clean.pin;
  return clean as T;
}
