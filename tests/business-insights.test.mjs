// Gợi ý Meta Ads: chọn đúng kết quả chính, nêu mẫu tốn tiền không ra kết quả, tần suất cao, mẫu tốt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { derive, recommendations, resultKey, totalsOf } from '../src/modules/business/adsInsights.js';
import { demoExtra } from '../src/modules/business/demo.js';

const x = demoExtra({ type: 'meta_ads', lastOk: 1 }, '2026-11-01', '2026-11-30').extra;

test('Meta result key and totals', () => {
  assert.equal(resultKey(x.campaigns), 'messaging');
  assert.equal(resultKey([{ spend: 10, purchases: 2, messaging: 5 }]), 'purchases');
  assert.equal(resultKey([{ spend: 10 }]), 'linkClicks');
  const T = totalsOf(x.campaigns, 'messaging');
  assert.equal(T.results, 176);
  assert.equal(Math.round(T.cpr), Math.round(17000000 / 176));
  const d = derive({ spend: 1000, impressions: 10000, linkClicks: 100, reach: 4000, messaging: 4 }, 'messaging');
  assert.equal(d.cpc, 10); assert.equal(d.ctr, 1); assert.equal(d.cpm, 100); assert.equal(d.frequency, 2.5); assert.equal(d.cpr, 250);
});

test('Meta recommendations flag waste, fatigue, winners and stopped delivery', () => {
  const recs = recommendations(x, { fmt: (v) => String(Math.round(v)) });
  const titles = recs.map((r) => r.title).join('\n');
  assert.match(titles, /1 mẫu quảng cáo đã tiêu 1900000 mà không ra tin nhắn nào/);
  assert.match(titles, /1 nhóm quảng cáo bị lặp lại quá nhiều/);
  assert.match(titles, /rẻ hơn trung bình/);
  assert.equal(recs[0].level, 'bad', 'problems come first');
  assert.ok(recs.find((r) => /không ra tin nhắn/.test(r.title)).items[0].name.includes('giảm giá'));
  const stopped = recommendations(x, { days: [{ d: '1', spend: 5 }, { d: '2', spend: 5 }, { d: '3', spend: 0 }, { d: '4', spend: 0 }, { d: '5', spend: 0 }] });
  assert.ok(stopped.some((r) => /ngừng chi tiêu/.test(r.title)));
  assert.deepEqual(recommendations({ campaigns: [] }), []);
});

test('Meta recommendations compare with the previous period', () => {
  const recs = recommendations(x, { cur: { spend: 200, conversions: null, messaging: 10, impressions: 1000, ctr: 1 }, prev: { spend: 100, messaging: 10, impressions: 1000, ctr: 2 } });
  assert.ok(recs.some((r) => /tăng 100%/.test(r.title)));
  assert.ok(recs.some((r) => /\(CTR\) giảm 50%/.test(r.title)));
});
