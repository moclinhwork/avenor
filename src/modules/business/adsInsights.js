// Meta Ads: chỉ số phái sinh và gợi ý cải thiện từ số liệu thật của MỘT tài khoản trong MỘT kỳ.
// Không cộng gộp giữa các tài khoản (khác múi giờ, khác mục tiêu). Ngưỡng được chọn bảo thủ để chỉ nêu điều đáng làm.
import { ratio } from './metrics.js';

export const RESULT_LABEL = { purchases: 'Lượt mua hàng', messaging: 'Cuộc trò chuyện qua tin nhắn', leads: 'Khách hàng tiềm năng', linkClicks: 'Lượt nhấp liên kết' };
export const RESULT_SHORT = { purchases: 'lượt mua', messaging: 'tin nhắn', leads: 'khách tiềm năng', linkClicks: 'lượt nhấp' };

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
  const share = (r) => `${Math.round((r.spend / T.spend) * 100)}% chi tiêu`;

  if (key === 'linkClicks') {
    out.push({ level: 'info', title: 'Chưa đo được chuyển đổi', text: 'Tài khoản này chưa ghi nhận lượt mua, tin nhắn hay khách tiềm năng, nên kết quả bên dưới đang tính bằng lượt nhấp liên kết. Hãy cài Meta Pixel và Conversions API (hoặc dùng mục tiêu Tin nhắn/Khách hàng tiềm năng) để Meta tối ưu theo khách thật.' });
  }

  // Chi tiền mà không ra kết quả.
  const waste = ads.filter((a) => a.results === 0 && a.spend >= Math.max(minSpend, T.cpr ? T.cpr * 2 : 0));
  if (waste.length && key !== 'linkClicks') {
    const w = sum(waste, 'spend');
    out.push({ level: 'bad', title: `${waste.length} mẫu quảng cáo đã tiêu ${fmt(w)} mà không ra ${unit} nào`, text: `Chiếm ${Math.round((w / T.spend) * 100)}% chi tiêu. Nên tạm dừng hoặc thay nội dung, rồi chuyển ngân sách sang các mẫu đang ra ${unit}.`, items: waste.slice(0, 5).map((a) => ({ name: a.name, note: `${fmt(a.spend)} · ${share(a)} · CTR ${d2(a.ctr)}%` })) });
  }

  // Mẫu quá đắt so với trung bình tài khoản.
  if (T.cpr) {
    const dear = ads.filter((a) => a.cpr && a.cpr >= T.cpr * 1.8 && a.spend >= minSpend);
    if (dear.length) out.push({ level: 'warn', title: `${dear.length} mẫu quảng cáo có chi phí/${unit} quá cao`, text: `Trung bình tài khoản là ${fmt(T.cpr)}/${unit}; các mẫu này đắt gấp 1,8 lần trở lên. Giảm ngân sách hoặc thử câu mở đầu, hình ảnh hay ưu đãi mới.`, items: dear.slice(0, 5).map((a) => ({ name: a.name, note: `${fmt(a.cpr)}/${unit} · ${a.results} ${unit} · ${share(a)}` })) });
    const wins = ads.filter((a) => a.cpr && a.cpr <= T.cpr * 0.7 && a.results >= 3).sort((a, b) => a.cpr - b.cpr);
    if (wins.length) out.push({ level: 'good', title: `${wins.length} mẫu quảng cáo rẻ hơn trung bình từ 30% trở lên`, text: 'Tăng ngân sách cho nhóm quảng cáo chứa các mẫu này từng bước (khoảng +20% mỗi 2–3 ngày để không bị học lại), và làm thêm biến thể từ chính các mẫu này.', items: wins.slice(0, 5).map((a) => ({ name: a.name, note: `${fmt(a.cpr)}/${unit} · ${a.results} ${unit}` })) });
  }

  // CTR thấp: mẫu chưa thu hút.
  if (T.ctr) {
    const dull = ads.filter((a) => a.impressions >= 2000 && a.ctr != null && a.ctr < T.ctr * 0.5 && a.spend >= T.spend * 0.03);
    if (dull.length) out.push({ level: 'warn', title: `${dull.length} mẫu quảng cáo có tỷ lệ nhấp (CTR) thấp`, text: `CTR liên kết chưa bằng một nửa mức trung bình của tài khoản (${d2(T.ctr)}%). 3 giây đầu hoặc hình chính chưa giữ chân người xem; thử câu mở đầu mạnh hơn, ảnh sản phẩm rõ hơn hoặc ghi giá.`, items: dull.slice(0, 5).map((a) => ({ name: a.name, note: `CTR ${d2(a.ctr)}% · ${fmt(a.spend)}` })) });
  }

  // Tần suất cao: người xem bị lặp lại, mẫu "mỏi".
  const tired = adsets.filter((a) => a.frequency != null && a.frequency >= 3.5 && a.spend >= T.spend * 0.05).sort((a, b) => b.frequency - a.frequency);
  if (tired.length) out.push({ level: 'warn', title: `${tired.length} nhóm quảng cáo bị lặp lại quá nhiều`, text: 'Cùng một người đã thấy quảng cáo từ 3,5 lần trở lên trong kỳ này. Chi phí thường tăng từ đây: thêm nội dung mới, mở rộng tệp hoặc dùng Advantage+ audience.', items: tired.slice(0, 5).map((a) => ({ name: a.name, note: `tần suất ${d2(a.frequency, 1)} · CPM ${a.cpm == null ? '—' : fmt(a.cpm)}` })) });

  // Ngân sách dồn vào một chiến dịch.
  const camps = extra.campaigns.map((r) => derive(r, key));
  if (camps.length >= 2 && camps[0].spend / T.spend >= 0.8) out.push({ level: 'info', title: `${Math.round((camps[0].spend / T.spend) * 100)}% chi tiêu dồn vào một chiến dịch`, text: `"${camps[0].name}" chiếm gần hết ngân sách. Không sao nếu đó là chiến dịch tốt nhất; nếu không, nên giữ một chiến dịch thử nghiệm nhỏ để luôn có mẫu thắng mới.` });

  // Vị trí hiển thị đắt.
  if (T.cpr && extra.placements?.length) {
    const pl = extra.placements.map((r) => derive(r, key));
    const badPl = pl.filter((r) => r.spend >= T.spend * 0.1 && (r.results === 0 || (r.cpr && r.cpr >= T.cpr * 1.5)));
    if (badPl.length) out.push({ level: 'warn', title: 'Một số vị trí hiển thị đắt hơn hẳn', text: 'Cân nhắc loại bỏ các vị trí này, hoặc làm nội dung riêng cho chúng (ví dụ video dọc 9:16 cho Reels/Stories).', items: badPl.slice(0, 4).map((r) => ({ name: r.name, note: `${r.cpr ? `${fmt(r.cpr)}/${unit}` : `không ra ${unit}`} · ${share(r)}` })) });
  }

  // Nhóm tuổi/giới tính tốt và kém nhất.
  if (T.cpr && extra.audience?.length) {
    const seg = extra.audience.map((r) => derive(r, key)).filter((r) => r.spend >= T.spend * 0.05);
    const ranked = seg.filter((r) => r.cpr).sort((a, b) => a.cpr - b.cpr);
    const lbl = (r) => `${r.gender === 'female' ? 'Nữ' : r.gender === 'male' ? 'Nam' : 'Không rõ'} ${r.age}`;
    if (ranked.length >= 2 && ranked[ranked.length - 1].cpr >= ranked[0].cpr * 2) {
      out.push({ level: 'info', title: `Nhóm khách hiệu quả nhất: ${lbl(ranked[0])}`, text: `Chỉ ${fmt(ranked[0].cpr)}/${unit}, so với ${fmt(ranked[ranked.length - 1].cpr)} ở nhóm ${lbl(ranked[ranked.length - 1])}. Viết nội dung hướng tới nhóm tốt nhất và xem có nên loại nhóm kém nhất không.` });
    }
    const zero = seg.filter((r) => r.results === 0 && key !== 'linkClicks' && r.spend >= T.spend * 0.08);
    if (zero.length) out.push({ level: 'warn', title: `${zero.length} nhóm tuổi/giới tính không ra ${unit} nào`, text: 'Các nhóm này vẫn chiếm một phần đáng kể chi tiêu.', items: zero.slice(0, 4).map((r) => ({ name: lbl(r), note: `${fmt(r.spend)} · ${share(r)}` })) });
  }

  // So với kỳ trước (theo số liệu ngày).
  if (cur && prev) {
    const resCur = key === 'purchases' ? cur.conversions : key === 'messaging' ? cur.messaging : null;
    const resPrev = key === 'purchases' ? prev.conversions : key === 'messaging' ? prev.messaging : null;
    const cprCur = resCur ? cur.spend / resCur : null, cprPrev = resPrev ? prev.spend / resPrev : null;
    const dCpr = pct(cprCur, cprPrev), dCtr = pct(cur.ctr, prev.ctr);
    const dCpm = pct(ratio(cur.spend, cur.impressions, 1000), ratio(prev.spend, prev.impressions, 1000));
    if (dCpr != null && dCpr >= 25) out.push({ level: 'warn', title: `Chi phí/${unit} tăng ${Math.round(dCpr)}% so với kỳ trước`, text: dCpm != null && dCpm >= 20 ? `CPM cũng tăng ${Math.round(dCpm)}%: chi phí hiển thị đắt lên (cạnh tranh hoặc tệp khách đã bão hoà). Làm mới nội dung và kiểm tra tần suất.` : 'CPM vẫn ổn định, nên vấn đề nằm ở mẫu quảng cáo hoặc ưu đãi: xem mẫu nào kém đi trong danh sách bên dưới.' });
    else if (dCpr != null && dCpr <= -20) out.push({ level: 'good', title: `Chi phí/${unit} giảm ${Math.round(-dCpr)}% so với kỳ trước`, text: 'Giữ nguyên những gì vừa thay đổi. Nếu tăng quy mô, hãy tăng ngân sách từ từ.' });
    if (dCtr != null && dCtr <= -20) out.push({ level: 'warn', title: `Tỷ lệ nhấp (CTR) giảm ${Math.round(-dCtr)}%`, text: 'Người xem phản hồi ít hơn với quảng cáo. Thay nội dung mới thường hiệu quả nhanh hơn đổi tệp khách.' });
  }

  // Ngừng phân phối gần đây.
  if (days?.length >= 5) {
    const last = days.slice(-3), before = days.slice(0, -3);
    if (last.every((d) => !d.spend) && before.some((d) => d.spend > 0)) out.push({ level: 'bad', title: 'Quảng cáo ngừng chi tiêu 3 ngày gần nhất', text: 'Kiểm tra trong Trình quản lý quảng cáo: lỗi thanh toán, quảng cáo bị từ chối, lịch chạy đã hết hoặc ngân sách đã chạm giới hạn.' });
  }

  const order = { bad: 0, warn: 1, good: 2, info: 3 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}
