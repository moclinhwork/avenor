// Google Ads: một tài khoản đã huỷ (CUSTOMER_NOT_ENABLED) không được làm hỏng cả danh sách tài khoản.
import test from 'node:test';
import assert from 'node:assert/strict';

const { SOURCES } = await import('../server/business/sources.mjs');

test('Google Ads account list skips canceled accounts and managers', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const J = (st, o) => new Response(JSON.stringify(o), { status: st });
    if (url.includes('listAccessibleCustomers')) return J(200, { resourceNames: ['customers/111', 'customers/222', 'customers/333'] });
    const id = url.match(/customers\/(\d+)/)[1];
    if (id === '111') return J(403, { error: { code: 403, message: 'The caller does not have permission', status: 'PERMISSION_DENIED', details: [{ errors: [{ errorCode: { authorizationError: 'CUSTOMER_NOT_ENABLED' }, message: 'not enabled' }] }] } });
    if (id === '333') return J(200, { results: [{ customer: { id, manager: true } }] });
    return J(200, { results: [{ customer: { id, descriptiveName: 'Mộc Linh', currencyCode: 'VND', timeZone: 'Asia/Ho_Chi_Minh' } }] });
  };
  try {
    assert.deepEqual(await SOURCES.google_ads.listAccounts('tok'), [{ id: '222', name: 'Mộc Linh', currency: 'VND', tz: 'Asia/Ho_Chi_Minh' }]);
  } finally { globalThis.fetch = real; }
});
