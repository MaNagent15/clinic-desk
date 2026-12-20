// Demo gateway: sends nothing. The message only appears in the SMS log (panel → پیامک‌ها).
// A real gateway is another file with the same shape: { name, send({ to, text }) → { ok, ref } | { ok: false, error } }.
export const demoGateway = {
  name: 'demo',
  async send({ to }) {
    if (!to) return { ok: false, error: 'no_phone' };
    return { ok: true, ref: 'demo-' + Date.now().toString(36) };
  },
};

// Always fails: for tests of the error and retry path only.
export const failingGateway = {
  name: 'demo-fail',
  async send() { return { ok: false, error: 'gateway_unreachable' }; },
};
