// Notify.lk SMS provider, tested without sending a real SMS (fetch is mocked).
describe('Notify.lk SMS provider', () => {
  let messaging;
  const realFetch = global.fetch;

  beforeAll(() => {
    jest.resetModules();
    process.env.MESSAGING_PROVIDER = 'notifylk';
    process.env.NOTIFY_USER_ID = '12345';
    process.env.NOTIFY_API_KEY = 'test-key';
    messaging = require('../services/messaging');
  });

  afterAll(() => {
    global.fetch = realFetch;
    process.env.MESSAGING_PROVIDER = 'log';
    jest.resetModules();
  });

  const fakeNotification = () => ({
    _id: 'n1',
    to: '+94771234567',
    body: 'Thank you! You earned 50 points. Your balance is 50.',
    attempts: 0,
    save: jest.fn().mockResolvedValue(undefined),
  });

  test('uses the SMS channel', () => {
    expect(messaging.activeChannel()).toBe('sms');
  });

  test('formats the number without the plus sign', () => {
    expect(messaging.toNotifyNumber('+94771234567')).toBe('94771234567');
  });

  test('a successful send is stored as sent with provider notifylk', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ status: 'success', data: 'Sent' }) });
    const n = fakeNotification();
    await messaging.deliver(n);

    const url = new URL(global.fetch.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe('https://app.notify.lk/api/v1/send');
    expect(url.searchParams.get('to')).toBe('94771234567');
    expect(url.searchParams.get('sender_id')).toBe('NotifyDEMO');
    expect(n).toMatchObject({ status: 'sent', provider: 'notifylk', error: null, attempts: 1 });
    expect(n.save).toHaveBeenCalled();
  });

  test('a gateway error is stored as failed with the reason, ready for Retry', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ status: 'error', errors: { balance: 'Insufficient balance' } }) });
    const n = fakeNotification();
    await messaging.deliver(n);
    expect(n.status).toBe('failed');
    expect(n.error).toMatch(/Insufficient balance/);
  });

  test('consent: SMS accepts the app consent switch, opt-out always wins', () => {
    expect(messaging.hasConsent({ consent: { whatsapp: true } }, 'sms')).toBe(true);
    expect(messaging.hasConsent({ consent: { sms: true } }, 'sms')).toBe(true);
    expect(messaging.hasConsent({ consent: { whatsapp: true, optedOutAt: new Date() } }, 'sms')).toBe(false);
    expect(messaging.hasConsent({ consent: {} }, 'sms')).toBe(false);
  });
});
