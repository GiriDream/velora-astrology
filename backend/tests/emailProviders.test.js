/**
 * tests/emailProviders.test.js — Verifies HTTPS email OTP providers (brevo, resend, webhook)
 * required for hosts like Render Free tier that block outbound SMTP ports.
 */

describe('HTTPS email OTP providers', () => {
  const ORIG_ENV = { ...process.env };
  const ORIG_FETCH = global.fetch;

  beforeEach(() => {
    jest.resetModules();
    process.env = {
      ...ORIG_ENV,
      NODE_ENV: 'test',
      OTP_EMAIL_PROVIDER: 'brevo',
      EMAIL_FROM: 'Velora Astrology <sender@example.com>',
      BREVO_API_KEY: 'xkeysib-test-key',
      RESEND_API_KEY: 're_test_key',
      EMAIL_WEBHOOK_URL: 'https://script.google.com/macros/s/demo/exec',
      EMAIL_WEBHOOK_SECRET: 'shared-secret-123',
    };
  });

  afterEach(() => {
    process.env = ORIG_ENV;
    global.fetch = ORIG_FETCH;
  });

  test('delivers via Brevo HTTP API over port 443', async () => {
    global.fetch = jest.fn(async () => ({ ok: true, status: 201 }));
    const { deliver } = require('../src/services/otpProviders'); // eslint-disable-line global-require
    await deliver('email', 'user@gmail.com', '482910', 'verify');

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.headers['api-key']).toBe('xkeysib-test-key');
    const payload = JSON.parse(init.body);
    expect(payload.sender).toEqual({ name: 'Velora Astrology', email: 'sender@example.com' });
    expect(payload.to).toEqual([{ email: 'user@gmail.com' }]);
    expect(payload.textContent).toContain('482910');
  });

  test('delivers via Resend HTTP API over port 443', async () => {
    process.env.OTP_EMAIL_PROVIDER = 'resend';
    global.fetch = jest.fn(async () => ({ ok: true, status: 200 }));
    const { deliver } = require('../src/services/otpProviders'); // eslint-disable-line global-require
    await deliver('email', 'user@gmail.com', '918273', 'reset');

    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers.Authorization).toBe('Bearer re_test_key');
    const payload = JSON.parse(init.body);
    expect(payload.text).toContain('918273');
  });

  test('delivers via HTTPS webhook (e.g. Google Apps Script)', async () => {
    process.env.OTP_EMAIL_PROVIDER = 'webhook';
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) }));
    const { deliver } = require('../src/services/otpProviders'); // eslint-disable-line global-require
    await deliver('email', 'user@gmail.com', '654321', 'verify');

    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe('https://script.google.com/macros/s/demo/exec');
    const payload = JSON.parse(init.body);
    expect(payload.secret).toBe('shared-secret-123');
    expect(payload.to).toBe('user@gmail.com');
    expect(payload.html).toContain('654321');
  });
});
