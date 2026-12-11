/**
 * utils/passwordPolicy.js — password strength rules (NIST 800-63B style: length first, block known-bad).
 */
const COMMON = new Set([
  'password', 'password1', 'password12', 'password123', 'passw0rd', '123456789', '1234567890', '12345678910',
  'qwertyuiop', 'qwerty123', 'qwertyuiop123', 'iloveyou123', 'welcome123', 'admin12345', 'letmein123',
  'abc1234567', '1q2w3e4r5t', 'india12345', 'india@123', 'chennai123', 'astrology123', 'velora123',
  'welcome@123', 'password@123', 'test123456', '0123456789', '9876543210',
]);

function checkPassword(password, email = '') {
  if (typeof password !== 'string') return 'Password is required';
  if (password.length < 10) return 'Password must be at least 10 characters';
  if (password.length > 128) return 'Password must be at most 128 characters';
  const lower = password.toLowerCase();
  if (COMMON.has(lower)) return 'This password is too common. Choose a less guessable one';
  if (/^(.)\1+$/.test(password)) return 'Password cannot be a single repeated character';
  const local = String(email).split('@')[0].toLowerCase();
  if (local.length >= 4 && lower.includes(local)) return 'Password must not contain your email name';
  return null;
}

module.exports = { checkPassword };
