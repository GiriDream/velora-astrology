/**
 * utils/phone.js: mobile number normalisation (E.164) and masking helpers.
 */
const { parsePhoneNumberFromString } = require('libphonenumber-js');

/** Returns the E.164 form ("+919876543210") for a valid international number, otherwise null. */
function normalizePhone(input) {
  const raw = String(input ?? '').trim().replace(/[\s().-]/g, '');
  if (!/^\+\d{8,15}$/.test(raw)) return null;
  const parsed = parsePhoneNumberFromString(raw);
  return parsed && parsed.isValid() ? parsed.number : null;
}

function maskPhone(e164) {
  const s = String(e164 || '');
  if (s.length < 7) return '';
  return `${s.slice(0, 3)}${'•'.repeat(Math.max(s.length - 7, 3))}${s.slice(-4)}`;
}

function maskEmail(email) {
  const [local = '', domain = ''] = String(email || '').split('@');
  if (!domain) return '';
  return `${local.slice(0, 1)}${'•'.repeat(Math.max(local.length - 1, 2))}@${domain}`;
}

module.exports = { normalizePhone, maskPhone, maskEmail };
