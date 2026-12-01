// Meta Ads: chỉ số phái sinh và gợi ý cải thiện từ số liệu thật của MỘT tài khoản trong MỘT kỳ.
// Không cộng gộp giữa các tài khoản (khác múi giờ, khác mục tiêu). Ngưỡng được chọn bảo thủ để chỉ nêu điều đáng làm.
import { ratio } from './metrics.js';

export const RESULT_LABEL = { purchases: 'Purchases', messaging: 'Messaging conversations', leads: 'Leads', linkClicks: 'Link clicks' };
export const RESULT_SHORT = { purchases: 'purchase', messaging: 'conversation', leads: 'lead', linkClicks: 'link click' };

const d2 = (v, d = 2) => (v == null ? '—' : v.toLocaleString('vi-VN', { maximumFractionDigits: d }));
const sum = (rows, k) => rows.reduce((a, r) => a + (r[k] || 0), 0);

/** Kết quả chính của tài khoản: mua hàng > tin nhắn > khách tiềm năng > lượt nhấp liên kết. */
export function resultKey(rows) {
  for (const k of ['purchases', 'messaging', 'leads']) if (sum(rows, k) > 0) return k;
  return 'linkClicks';
}

/** Thêm CTR (liên kết), CPC, CPM, tần suất, chi phí/kết quả, ROAS vào một dòng. */
export function derive(r, key) {
  const results = r[key] || 0;
  return {
    ...r, results,
    ctr: ratio(r.linkClicks, r.impressions, 100), ctrAll: ratio(r.clicks, r.impressions, 100),
    cpc: ratio(r.spend, r.linkClicks), cpm: ratio(r.spend, r.impressions, 1000),
    frequency: r.frequency ?? (r.reach ? r.impressions / r.reach : null),
    cpr: results ? r.spend / results : null,
    roas: r.purchaseValue ? ratio(r.purchaseValue, r.spend) : null,
  };
}

/** Tổng hợp cả kỳ từ bảng chiến dịch (đủ chính xác cho tỷ lệ; reach không cộng được nên bỏ). */
export function totalsOf(rows, key) {
  const t = { spend: sum(rows, 'spend'), impressions: sum(rows, 'impressions'), clicks: sum(rows, 'clicks'), linkClicks: sum(rows, 'linkClicks'), purchases: sum(rows, 'purchases'), purchaseValue: sum(rows, 'purchaseValue'), messaging: sum(rows, 'messaging'), leads: sum(rows, 'leads') };
  return derive({ ...t, reach: null, frequency: null }, key);
}

/** Chỉ số theo ngày cho biểu đồ hiệu quả (từ số liệu ngày đã đồng bộ). */
export function dailyRatio(day, metric, key) {
  if (!day || Object.keys(day).length === 1) return null;
  const res = key === 'purchases' ? day.conversions : key === 'messaging' ? day.messaging : null;
  if (metric === 'cpr') return res ? day.spend / res : null;
  if (metric === 'cpc') return ratio(day.spend, day.clicks);
  if (metric === 'ctr') return ratio(day.clicks, day.impressions, 100);
  if (metric === 'cpm') return ratio(day.spend, day.impressions, 1000);
  return null;
}

const pct = (a, b) => (a == null || b == null || b === 0 ? null : ((a - b) / b) * 100);

/**
 * Gợi ý cải thiện. Mỗi mục: { level: 'bad'|'warn'|'good'|'info', title, text, items?: [{name, note}] }.
 * extra: số liệu kỳ (campaigns/adsets/ads/placements/audience). cur/prev: tổng theo ngày (adsTotals) của kỳ này và kỳ trước.
 */
export function recommendations(extra, { cur, prev, days, fmt = (v) => String(Math.round(v)) } = {}) {
  const out = [];
  if (!extra?.campaigns?.length) return out;
  const key = resultKey(extra.campaigns);
  const T = totalsOf(extra.campaigns, key);
  if (!T.spend) return out;
  const unit = RESULT_SHORT[key];
  const ads = (extra.ads || []).map((r) => derive(r, key));
  const adsets = (extra.adsets || []).map((r) => derive(r, key));
  const minSpend = Math.max(T.spend * 0.05, T.cpr ? T.cpr * 1.5 : 0);
  const share = (r) => `${Math.round((r.spend / T.spend) * 100)}% of spend`;

  if (key === 'linkClicks') {
    out.push({ level: 'info', title: 'No conversions are being tracked', text: 'This account reports no purchases, messaging conversations or leads, so results below are link clicks. Set up the Meta Pixel and Conversions API (or use a Messages/Leads objective) so Meta can optimise for real customers.' });
  }

  // Chi tiền mà không ra kết quả.
  const waste = ads.filter((a) => a.results === 0 && a.spend >= Math.max(minSpend, T.cpr ? T.cpr * 2 : 0));
  if (waste.length && key !== 'linkClicks') {
    const w = sum(waste, 'spend');
    out.push({ level: 'bad', title: `${waste.length} ad${waste.length > 1 ? 's' : ''} spent ${fmt(w)} with no ${unit}s`, text: `That is ${Math.round((w / T.spend) * 100)}% of spend. Pause them or replace the creative, and move the budget to the ads that bring ${unit}s.`, items: waste.slice(0, 5).map((a) => ({ name: a.name, note: `${fmt(a.spend)} · ${share(a)} · CTR ${d2(a.ctr)}%` })) });
  }

  // Mẫu quá đắt so với trung bình tài khoản.
  if (T.cpr) {
    const dear = ads.filter((a) => a.cpr && a.cpr >= T.cpr * 1.8 && a.spend >= minSpend);
    if (dear.length) out.push({ level: 'warn', title: `${dear.length} ad${dear.length > 1 ? 's' : ''} cost far more per ${unit}`, text: `Account average is ${fmt(T.cpr)} per ${unit}; these cost at least 1.8× that. Lower their budget or test a new hook, image or offer.`, items: dear.slice(0, 5).map((a) => ({ name: a.name, note: `${fmt(a.cpr)} per ${unit} · ${a.results} ${unit}s · ${share(a)}` })) });
    const wins = ads.filter((a) => a.cpr && a.cpr <= T.cpr * 0.7 && a.results >= 3).sort((a, b) => a.cpr - b.cpr);
    if (wins.length) out.push({ level: 'good', title: `${wins.length} ad${wins.length > 1 ? 's' : ''} beat the average by 30% or more`, text: `Give their ad sets more budget step by step (about +20% every 2–3 days, so learning is not reset), and make new variations of these creatives.`, items: wins.slice(0, 5).map((a) => ({ name: a.name, note: `${fmt(a.cpr)} per ${unit} · ${a.results} ${unit}s` })) });
  }

  // CTR thấp: mẫu chưa thu hút.
  if (T.ctr) {
    const dull = ads.filter((a) => a.impressions >= 2000 && a.ctr != null && a.ctr < T.ctr * 0.5 && a.spend >= T.spend * 0.03);
    if (dull.length) out.push({ level: 'warn', title: `${dull.length} ad${dull.length > 1 ? 's have' : ' has'} a low click-through rate`, text: `Link CTR is under half the account average (${d2(T.ctr)}%). The first 3 seconds or the main image is not stopping people; try a stronger hook, a clearer product photo or price.`, items: dull.slice(0, 5).map((a) => ({ name: a.name, note: `CTR ${d2(a.ctr)}% · ${fmt(a.spend)}` })) });
  }

  // Tần suất cao: người xem bị lặp lại, mẫu "mỏi".
  const tired = adsets.filter((a) => a.frequency != null && a.frequency >= 3.5 && a.spend >= T.spend * 0.05).sort((a, b) => b.frequency - a.frequency);
  if (tired.length) out.push({ level: 'warn', title: `Audience fatigue in ${tired.length} ad set${tired.length > 1 ? 's' : ''}`, text: 'The same people saw these ads 3.5 times or more in this period. Costs usually climb from here: add fresh creatives, widen the audience or use Advantage+ audience.', items: tired.slice(0, 5).map((a) => ({ name: a.name, note: `frequency ${d2(a.frequency, 1)} · CPM ${a.cpm == null ? '—' : fmt(a.cpm)}` })) });

  // Ngân sách dồn vào một chiến dịch.
  const camps = extra.campaigns.map((r) => derive(r, key));
  if (camps.length >= 2 && camps[0].spend / T.spend >= 0.8) out.push({ level: 'info', title: `${Math.round((camps[0].spend / T.spend) * 100)}% of spend is in one campaign`, text: `"${camps[0].name}" takes most of the budget. That is fine if it performs best; otherwise keep a smaller test campaign running so you always have new winners ready.` });

  // Vị trí hiển thị đắt.
  if (T.cpr && extra.placements?.length) {
    const pl = extra.placements.map((r) => derive(r, key));
    const badPl = pl.filter((r) => r.spend >= T.spend * 0.1 && (r.results === 0 || (r.cpr && r.cpr >= T.cpr * 1.5)));
    if (badPl.length) out.push({ level: 'warn', title: 'Some placements cost much more per result', text: `Consider excluding them or giving them their own creative (e.g. vertical 9:16 for Reels/Stories).`, items: badPl.slice(0, 4).map((r) => ({ name: r.name, note: `${r.cpr ? `${fmt(r.cpr)} per ${unit}` : `no ${unit}s`} · ${share(r)}` })) });
  }

  // Nhóm tuổi/giới tính tốt và kém nhất.
  if (T.cpr && extra.audience?.length) {
    const seg = extra.audience.map((r) => derive(r, key)).filter((r) => r.spend >= T.spend * 0.05);
    const ranked = seg.filter((r) => r.cpr).sort((a, b) => a.cpr - b.cpr);
    const lbl = (r) => `${r.gender === 'female' ? 'Women' : r.gender === 'male' ? 'Men' : 'Unknown'} ${r.age}`;
    if (ranked.length >= 2 && ranked[ranked.length - 1].cpr >= ranked[0].cpr * 2) {
      out.push({ level: 'info', title: `Best audience: ${lbl(ranked[0])}`, text: `They cost ${fmt(ranked[0].cpr)} per ${unit}, against ${fmt(ranked[ranked.length - 1].cpr)} for ${lbl(ranked[ranked.length - 1])}. Write creatives for the best group and check whether the weakest one should be excluded.` });
    }
    const zero = seg.filter((r) => r.results === 0 && key !== 'linkClicks' && r.spend >= T.spend * 0.08);
    if (zero.length) out.push({ level: 'warn', title: `${zero.length} audience group${zero.length > 1 ? 's' : ''} brought no ${unit}s`, text: 'They took a noticeable share of spend.', items: zero.slice(0, 4).map((r) => ({ name: lbl(r), note: `${fmt(r.spend)} · ${share(r)}` })) });
  }

  // So với kỳ trước (theo số liệu ngày).
  if (cur && prev) {
    const resCur = key === 'purchases' ? cur.conversions : key === 'messaging' ? cur.messaging : null;
    const resPrev = key === 'purchases' ? prev.conversions : key === 'messaging' ? prev.messaging : null;
    const cprCur = resCur ? cur.spend / resCur : null, cprPrev = resPrev ? prev.spend / resPrev : null;
    const dCpr = pct(cprCur, cprPrev), dCtr = pct(cur.ctr, prev.ctr);
    const dCpm = pct(ratio(cur.spend, cur.impressions, 1000), ratio(prev.spend, prev.impressions, 1000));
    if (dCpr != null && dCpr >= 25) out.push({ level: 'warn', title: `Cost per ${unit} rose ${Math.round(dCpr)}% vs the previous period`, text: dCpm != null && dCpm >= 20 ? `CPM also rose ${Math.round(dCpm)}%: ads cost more to show (competition or a tired audience). Refresh creatives and check frequency.` : 'CPM is stable, so the drop is in the ads or the offer: check which ads got worse below.' });
    else if (dCpr != null && dCpr <= -20) out.push({ level: 'good', title: `Cost per ${unit} fell ${Math.round(-dCpr)}% vs the previous period`, text: 'Keep what changed. If you scale, raise budgets gradually.' });
    if (dCtr != null && dCtr <= -20) out.push({ level: 'warn', title: `Click-through rate fell ${Math.round(-dCtr)}%`, text: 'People are reacting less to the ads. New creatives usually fix this faster than audience changes.' });
  }

  // Ngừng phân phối gần đây.
  if (days?.length >= 5) {
    const last = days.slice(-3), before = days.slice(0, -3);
    if (last.every((d) => !d.spend) && before.some((d) => d.spend > 0)) out.push({ level: 'bad', title: 'Ads stopped spending in the last 3 days', text: 'Check for a payment problem, a rejected ad, an ended schedule or a budget at its limit in Ads Manager.' });
  }

  const order = { bad: 0, warn: 1, good: 2, info: 3 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}
