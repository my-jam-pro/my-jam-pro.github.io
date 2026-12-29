/**
 * Unified Phone Normalization Utility
 * Standardizes phone numbers across Jam store & Store pro before:
 * - Active Store pro account verification
 * - Notification routing & session indexing
 * - Electronic voucher delivery & archive search
 */

const ARABIC_DIGITS_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

/**
 * Converts Arabic-Indic/Persian numerals to ASCII digits, removes all spaces/symbols,
 * and strips repeated international/local prefixes (00967 / +967 / 967 / leading 0)
 * so the exact same canonical subscriber number is always produced.
 */
export function normalizePhoneNumber(rawPhone?: string | null): string {
  if (!rawPhone) return '';

  // 1. Normalize Arabic-Indic & Persian digits to standard ASCII digits
  const asciiConverted = String(rawPhone)
    .trim()
    .replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_DIGITS_MAP[ch] || ch);

  // 2. Strip all non-digit characters (+, -, spaces, parentheses, directional marks, etc.)
  let digits = asciiConverted.replace(/\D/g, '');
  if (!digits) return '';

  // 3. Iteratively strip repeated country prefixes (00967 / 967) and leading trunk zeros (0)
  //    e.g., "+967 0777 503 191" -> "9670777503191" -> "777503191"
  //    e.g., "00967 00967 777503191" -> "777503191"
  //    e.g., "0777503191" -> "777503191"
  let guard = 0;
  while (guard < 6) {
    guard++;
    const prev = digits;
    if (digits.startsWith('00967') && digits.length >= 12) {
      digits = digits.slice(5);
    } else if (digits.startsWith('967') && digits.length >= 10) {
      digits = digits.slice(3);
    } else if (digits.startsWith('00') && digits.length > 10) {
      digits = digits.slice(2);
    } else if (digits.startsWith('0') && digits.length >= 9) {
      digits = digits.slice(1);
    }
    if (digits === prev) break;
  }

  return digits;
}

/**
 * Generates up to 10 Firestore-safe phone variants for exact `where('phone', 'in', variants)` queries
 * to match legacy records stored with or without +967 / 00967 / 967 / leading 0.
 */
export function buildPhoneLookupVariants(rawPhone?: string | null): string[] {
  const trimmed = String(rawPhone || '').trim();
  const asciiDigits = trimmed
    .replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_DIGITS_MAP[ch] || ch)
    .replace(/\D/g, '');
  const canonical = normalizePhoneNumber(rawPhone);

  const variants = new Set<string>();
  if (canonical) {
    variants.add(canonical);
    variants.add(`0${canonical}`);
    variants.add(`967${canonical}`);
    variants.add(`+967${canonical}`);
    variants.add(`00967${canonical}`);
  }
  if (asciiDigits && !variants.has(asciiDigits)) {
    variants.add(asciiDigits);
  }
  if (trimmed && !variants.has(trimmed)) {
    variants.add(trimmed);
  }

  return Array.from(variants).filter(Boolean).slice(0, 10);
}

/**
 * Compares two phone inputs using canonical normalization.
 */
export function phonesMatch(a?: string | null, b?: string | null): boolean {
  const na = normalizePhoneNumber(a);
  const nb = normalizePhoneNumber(b);
  if (!na || !nb) return false;
  return na === nb;
}
