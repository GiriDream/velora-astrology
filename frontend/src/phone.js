/** Country calling codes offered on the sign-up form (users may also type a full +code number). */
export const COUNTRY_CODES = [
  { code: '+91', label: 'India (+91)' },
  { code: '+94', label: 'Sri Lanka (+94)' },
  { code: '+65', label: 'Singapore (+65)' },
  { code: '+60', label: 'Malaysia (+60)' },
  { code: '+971', label: 'UAE (+971)' },
  { code: '+966', label: 'Saudi Arabia (+966)' },
  { code: '+974', label: 'Qatar (+974)' },
  { code: '+965', label: 'Kuwait (+965)' },
  { code: '+1', label: 'USA / Canada (+1)' },
  { code: '+44', label: 'United Kingdom (+44)' },
  { code: '+61', label: 'Australia (+61)' },
  { code: '+49', label: 'Germany (+49)' },
];

/** "98765 43210" + "+91" -> "+919876543210" (the server validates it fully). */
export function toE164(countryCode, national) {
  const raw = String(national || '').trim();
  if (raw.startsWith('+')) return `+${raw.replace(/\D/g, '')}`;
  return `${countryCode}${raw.replace(/\D/g, '').replace(/^0+/, '')}`;
}

/** Client-side sanity check matching backend E.164 rules (server verifies strictly via libphonenumber-js). */
export function validatePhoneInput(countryCode, national) {
  const trimmed = String(national || '').trim();
  if (!trimmed) return 'Mobile number is required.';
  const e164 = toE164(countryCode, trimmed);
  if (!/^\+\d{8,15}$/.test(e164)) {
    return 'Enter a valid mobile number (8–15 digits including country code).';
  }
  if (countryCode === '+91' && !trimmed.startsWith('+') && !/^\+91[6-9]\d{9}$/.test(e164)) {
    return 'Enter a valid 10-digit Indian mobile number.';
  }
  return '';
}
