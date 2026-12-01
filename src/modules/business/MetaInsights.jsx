// Meta Ads: phân tích sâu cho MỘT tài khoản trong kỳ đang xem — gợi ý cải thiện, xu hướng hiệu quả,
// chiến dịch / nhóm quảng cáo / mẫu quảng cáo, vị trí hiển thị, tuổi và giới tính.
import { useMemo, useState } from 'react';
import Icon from '../../ui/Icon.jsx';
import { useExtra, useRange } from './api.js';
import { addDay, dayIn, fmtInt, fmtMoneyShort, fmtNum, fmtPct, series } from './metrics.js';
import { DayBars, Section, Seg, StateBox } from './ui.jsx';
import { dailyRatio, derive, recommendations, RESULT_LABEL, RESULT_SHORT, resultKey, totalsOf } from './adsInsights.js';

const LEVEL = { bad: { icon: 'alert', cls: 'rose', label: 'Cần sửa' }, warn: { icon: 'alert', cls: 'amber', label: 'Nên cải thiện' }, good: { icon: 'trend', cls: 'good', label: 'Nên tăng' }, info: { icon: 'bulb', cls: '', label: 'Lưu ý' } };
const STATUS_TXT = { ACTIVE: 'đang chạy', PAUSED: 'tạm dừng', CAMPAIGN_PAUSED: 'chiến dịch tạm dừng', ADSET_PAUSED: 'nhóm tạm dừng', DISAPPROVED: 'bị từ chối', WITH_ISSUES: 'có vấn đề', IN_PROCESS: 'đang xét duyệt', PENDING_REVIEW: 'đang xét duyệt', ARCHIVED: 'đã lưu trữ', DELETED: 'đã xoá' };

export default function MetaInsights({ ctx, conn, cur, prev }) {
  const { p, demo } = ctx;
  const ex = useExtra(conn, p.from, p.to, demo);
  const cy = conn.currency || '';
  const money = (v) => fmtMoneyShort(v, cy);
  const x = ex.data?.extra;
  const key = x?.campaigns?.length ? resultKey(x.campaigns) : 'linkClicks';
  const T = x?.campaigns?.length ? totalsOf(x.campaigns, key) : null;
  // Ngày đã trọn (bỏ hôm nay theo múi giờ của tài khoản) để kiểm tra ngừng phân phối.
  const today = dayIn(conn.tz);
  const days = (cur.data?.days || []).filter((d) => d.d < today).sort((a, b) => a.d.localeCompare(b.d));
  const recs = useMemo(() => recommendations(x, { cur: cur.t, prev: prev.t, days, fmt: money }), [x, cur.t, prev.t, days.length]);

  if (ex.loading && !x) return <Section title="Phân tích"><StateBox kind="loading" /></Section>;
  if (!x) return ex.error ? <Section title="Phân tích"><StateBox kind="error" title="Không tải được phân tích" text={ex.error === 'needs_auth' ? 'Quyền truy cập đã hết hạn: hãy kết nối lại Meta Ads.' : ex.error} action="Thử lại" onAction={ex.reload} /></Section> : null;
  if (!x.campaigns?.length || !T?.spend) return <Section title="Phân tích"><div className="empty">Kỳ này chưa có chi tiêu quảng cáo nên chưa có gì để phân tích.</div></Section>;

  return (
    <>
      <Section title={<><Icon name="bulb" size={16} /> Cần cải thiện gì</>} right={<span className="faint" style={{ fontSize: 12 }}>{p.label}</span>}>
        <div className="faint bz-chart-sub">Kết quả chính: <b>{RESULT_LABEL[key]}</b> · {fmtInt(T.results)} kết quả, {money(T.cpr)} mỗi kết quả · chỉ tính trên tài khoản này{ex.data?.stale ? ' · đang hiện bản phân tích đã lưu gần nhất' : ''}</div>
        {recs.length ? <div className="bz-recs">{recs.map((r, i) => <Rec key={i} r={r} />)}</div>
          : <div className="bz-note"><Icon name="check" size={13} />Kỳ này chưa thấy vấn đề rõ ràng. Hãy tiếp tục thử 2–3 mẫu quảng cáo mới mỗi tuần.</div>}
      </Section>
      <Trend ctx={ctx} conn={conn} rkey={key} money={money} />
      <Breakdown title="Chiến dịch" rows={x.campaigns} rkey={key} T={T} money={money} />
      <Breakdown title="Nhóm quảng cáo" rows={x.adsets} rkey={key} T={T} money={money} parent={x.campaigns} />
      <Breakdown title="Mẫu quảng cáo" rows={x.ads} rkey={key} T={T} money={money} ads />
      <Placements rows={x.placements} rkey={key} T={T} money={money} />
      <Audience rows={x.audience} rkey={key} T={T} money={money} />
    </>
  );
}

function Rec({ r }) {
  const L = LEVEL[r.level];
  return (
    <div className={`bz-rec ${L.cls}`}>
      <div className="bz-rec-head"><Icon name={L.icon} size={14} /><span className="bz-rec-tag">{L.label}</span><b>{r.title}</b></div>
      <p>{r.text}</p>
      {r.items?.length > 0 && <ul>{r.items.map((it, i) => <li key={i}><span>{it.name}</span><small>{it.note}</small></li>)}</ul>}
    </div>
  );
}

// Xu hướng hiệu quả theo ngày: chi phí/kết quả, CPC, CTR, CPM.
function Trend({ ctx, conn, rkey, money }) {
  const { p, demo } = ctx;
  const from = p.key === 'today' || p.key === 'yesterday' ? addDay(p.to, -13) : p.from;
  const r = useRange(conn, from, p.to, null, demo);
  const opts = [...(rkey === 'purchases' || rkey === 'messaging' ? [['cpr', `Chi phí/${RESULT_SHORT[rkey]}`]] : []), ['cpc', 'CPC'], ['ctr', 'CTR'], ['cpm', 'CPM']];
  const [m, setM] = useState(opts[0][0]);
  const by = new Map((r.data?.days || []).map((d) => [d.d, d]));
  const today = dayIn(conn.tz);
  const pts = series(r.data?.days, from, p.to, 'spend').filter((d) => d.d <= today).map((d) => ({ d: d.d, v: dailyRatio(by.get(d.d), m, rkey) }));
  const fmt = m === 'ctr' ? (v) => fmtPct(v, 2) : money;
  return (
    <Section title="Hiệu quả theo ngày" right={<Seg value={m} onChange={setM} label="Chỉ số hiệu quả" options={opts} />}>
      <div className="faint bz-chart-sub">{m === 'ctr' ? 'Lượt nhấp (tất cả) ÷ lượt hiển thị' : m === 'cpc' ? 'Chi tiêu ÷ lượt nhấp (tất cả)' : m === 'cpm' ? 'Chi phí cho 1.000 lượt hiển thị' : `Chi tiêu ÷ ${RESULT_LABEL[rkey].toLowerCase()}`} · {m === 'ctr' ? 'càng cao càng tốt' : 'càng thấp càng tốt'} · {conn.tz ? `ngày theo múi giờ ${conn.tz}` : ''}</div>
      <DayBars pts={pts} format={fmt} color={m === 'ctr' ? 'var(--good)' : 'var(--sky)'} highlight={p.to} />
    </Section>
  );
}

const SORTS = [['spend', 'Chi tiêu'], ['cpr', 'Chi phí/kết quả'], ['ctr', 'CTR']];
function Breakdown({ title, rows, rkey, T, money, ads, parent }) {
  const [sort, setSort] = useState('spend');
  const [all, setAll] = useState(false);
  if (!rows?.length) return null;
  const list = rows.map((r) => derive(r, rkey)).sort((a, b) => (sort === 'spend' ? b.spend - a.spend : sort === 'ctr' ? (b.ctr ?? -1) - (a.ctr ?? -1) : (a.cpr ?? Infinity) - (b.cpr ?? Infinity)));
  const shown = all ? list : list.slice(0, 8);
  const camp = new Map((parent || []).map((c) => [c.id, c.name]));
  const unit = RESULT_SHORT[rkey];
  return (
    <Section title={title} right={<Seg value={sort} onChange={setSort} label={`Sắp xếp ${title}`} options={SORTS} />}>
      <div className="bz-list">
        {shown.map((r) => {
          const tone = T.cpr && r.cpr ? (r.cpr <= T.cpr * 0.7 ? 'good' : r.cpr >= T.cpr * 1.5 ? 'rose' : '') : r.results === 0 && r.spend >= T.spend * 0.05 && rkey !== 'linkClicks' ? 'rose' : '';
          return (
            <div key={r.id} className="bz-li bz-ad">
              {ads && (r.thumb ? <img className="bz-thumb" src={r.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="bz-thumb" />)}
              <span className="bz-li-main">
                <span className="bz-ad-name">{r.name}{r.status && r.status !== 'ACTIVE' ? <small className="bz-pill">{STATUS_TXT[r.status] || r.status.toLowerCase()}</small> : null}</span>
                <span className="bz-bar"><i style={{ width: `${Math.min(100, (r.spend / T.spend) * 100)}%` }} /></span>
                <small>
                  {fmtInt(r.results)} {unit} · <b className={tone}>{r.cpr ? `${money(r.cpr)}/${unit}` : `không có ${unit}`}</b> · CTR {fmtPct(r.ctr, 2)} · CPM {money(r.cpm)}
                  {r.frequency != null ? ` · tần suất ${fmtNum(r.frequency, 1)}` : ''}{r.roas != null ? ` · ROAS ${fmtNum(r.roas, 2)}×` : ''}
                  {camp.size && camp.get(r.campaignId) ? ` · ${camp.get(r.campaignId)}` : ''}
                </small>
              </span>
              <span className="bz-li-amt">{money(r.spend)}<small>{Math.round((r.spend / T.spend) * 100)}%</small></span>
            </div>
          );
        })}
      </div>
      {list.length > 8 && <button className="link" style={{ marginTop: 6 }} onClick={() => setAll(!all)}>{all ? 'Thu gọn' : `Xem tất cả ${list.length}`}</button>}
    </Section>
  );
}

function Placements({ rows, rkey, T, money }) {
  if (!rows?.length) return null;
  const list = rows.map((r) => derive(r, rkey)).slice(0, 10);
  const unit = RESULT_SHORT[rkey];
  return (
    <Section title="Vị trí hiển thị" right={<span className="faint" style={{ fontSize: 12 }}>tỷ trọng chi tiêu</span>}>
      <div className="bz-list">{list.map((r) => (
        <div key={r.name} className="bz-li">
          <span className="bz-li-main">{r.name.replace(/_/g, ' ')}<span className="bz-bar"><i style={{ width: `${(r.spend / T.spend) * 100}%` }} /></span><small>{r.cpr ? `${money(r.cpr)}/${unit}` : `không có ${unit}`} · CTR {fmtPct(r.ctr, 2)} · CPM {money(r.cpm)}</small></span>
          <span className="bz-li-amt">{money(r.spend)}</span>
        </div>
      ))}</div>
    </Section>
  );
}

// Tuổi × giới tính: ô càng đậm càng nhiều chi tiêu; số trong ô là chi phí/kết quả.
function Audience({ rows, rkey, T, money }) {
  if (!rows?.length) return null;
  const list = rows.map((r) => derive(r, rkey));
  const ages = [...new Set(list.map((r) => r.age))].sort();
  const genders = ['female', 'male', 'unknown'].filter((g) => list.some((r) => r.gender === g));
  const max = Math.max(...list.map((r) => r.spend));
  const cell = (a, g) => list.find((r) => r.age === a && r.gender === g);
  const unit = RESULT_SHORT[rkey];
  return (
    <Section title="Tuổi và giới tính" right={<span className="faint" style={{ fontSize: 12 }}>chi phí/{unit}</span>}>
      <div className="bz-heat" style={{ gridTemplateColumns: `64px repeat(${genders.length}, minmax(0, 1fr))` }}>
        <span />{genders.map((g) => <b key={g}>{g === 'female' ? 'Nữ' : g === 'male' ? 'Nam' : 'Không rõ'}</b>)}
        {ages.map((a) => [
          <b key={a}>{a}</b>,
          ...genders.map((g) => {
            const r = cell(a, g);
            if (!r) return <span key={a + g} className="bz-heat-cell">—</span>;
            const tone = T.cpr && r.cpr ? (r.cpr <= T.cpr * 0.7 ? 'good' : r.cpr >= T.cpr * 1.5 ? 'rose' : '') : '';
            return (
              <span key={a + g} className={`bz-heat-cell ${tone}`} style={{ '--a': max ? (0.12 + 0.6 * (r.spend / max)).toFixed(2) : 0 }} title={`Đã tiêu ${money(r.spend)} · ${fmtInt(r.results)} ${unit}`}>
                <b>{r.cpr ? money(r.cpr) : '—'}</b><small>{Math.round((r.spend / T.spend) * 100)}%</small>
              </span>
            );
          }),
        ])}
      </div>
      <div className="faint bz-chart-sub" style={{ marginTop: 6 }}>Màu càng đậm = chi tiêu càng nhiều · xanh = rẻ hơn trung bình từ 30% · đỏ = đắt hơn từ 50%</div>
    </Section>
  );
}
