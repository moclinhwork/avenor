// Meta Ads: phân tích sâu cho MỘT tài khoản trong kỳ đang xem — gợi ý cải thiện, xu hướng hiệu quả,
// chiến dịch / nhóm quảng cáo / mẫu quảng cáo, vị trí hiển thị, tuổi và giới tính.
import { useMemo, useState } from 'react';
import Icon from '../../ui/Icon.jsx';
import { useExtra, useRange } from './api.js';
import { addDay, dayIn, fmtInt, fmtMoneyShort, fmtNum, fmtPct, series } from './metrics.js';
import { DayBars, Section, Seg, StateBox } from './ui.jsx';
import { dailyRatio, derive, recommendations, RESULT_LABEL, RESULT_SHORT, resultKey, totalsOf } from './adsInsights.js';

const LEVEL = { bad: { icon: 'alert', cls: 'rose', label: 'Fix' }, warn: { icon: 'alert', cls: 'amber', label: 'Improve' }, good: { icon: 'trend', cls: 'good', label: 'Scale' }, info: { icon: 'bulb', cls: '', label: 'Note' } };
const STATUS_TXT = { ACTIVE: 'active', PAUSED: 'paused', CAMPAIGN_PAUSED: 'campaign paused', ADSET_PAUSED: 'ad set paused', DISAPPROVED: 'rejected', WITH_ISSUES: 'has issues', IN_PROCESS: 'in review', PENDING_REVIEW: 'in review', ARCHIVED: 'archived', DELETED: 'deleted' };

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

  if (ex.loading && !x) return <Section title="Analysis"><StateBox kind="loading" /></Section>;
  if (!x) return ex.error ? <Section title="Analysis"><StateBox kind="error" title="Couldn't load the analysis" text={ex.error === 'needs_auth' ? 'Access expired: reconnect Meta Ads.' : ex.error} action="Retry" onAction={ex.reload} /></Section> : null;
  if (!x.campaigns?.length || !T?.spend) return <Section title="Analysis"><div className="empty">No ad spend in this period, so there is nothing to analyse yet.</div></Section>;

  return (
    <>
      <Section title={<><Icon name="bulb" size={16} /> What to improve</>} right={<span className="faint" style={{ fontSize: 12 }}>{p.label}</span>}>
        <div className="faint bz-chart-sub">Main result: <b>{RESULT_LABEL[key]}</b> · {fmtInt(T.results)} at {money(T.cpr)} each · based on this account only{ex.data?.stale ? ' · showing the last saved analysis' : ''}</div>
        {recs.length ? <div className="bz-recs">{recs.map((r, i) => <Rec key={i} r={r} />)}</div>
          : <div className="bz-note"><Icon name="check" size={13} />No clear problems found in this period. Keep testing 2–3 new creatives a week.</div>}
      </Section>
      <Trend ctx={ctx} conn={conn} rkey={key} money={money} />
      <Breakdown title="Campaigns" rows={x.campaigns} rkey={key} T={T} money={money} />
      <Breakdown title="Ad sets" rows={x.adsets} rkey={key} T={T} money={money} parent={x.campaigns} />
      <Breakdown title="Ads" rows={x.ads} rkey={key} T={T} money={money} ads />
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
  const opts = [...(rkey === 'purchases' || rkey === 'messaging' ? [['cpr', `Cost / ${RESULT_SHORT[rkey]}`]] : []), ['cpc', 'CPC'], ['ctr', 'CTR'], ['cpm', 'CPM']];
  const [m, setM] = useState(opts[0][0]);
  const by = new Map((r.data?.days || []).map((d) => [d.d, d]));
  const today = dayIn(conn.tz);
  const pts = series(r.data?.days, from, p.to, 'spend').filter((d) => d.d <= today).map((d) => ({ d: d.d, v: dailyRatio(by.get(d.d), m, rkey) }));
  const fmt = m === 'ctr' ? (v) => fmtPct(v, 2) : money;
  return (
    <Section title="Efficiency per day" right={<Seg value={m} onChange={setM} label="Efficiency metric" options={opts} />}>
      <div className="faint bz-chart-sub">{m === 'ctr' ? 'Clicks (all) ÷ impressions' : m === 'cpc' ? 'Spend ÷ clicks (all)' : m === 'cpm' ? 'Cost per 1,000 impressions' : `Spend ÷ ${RESULT_LABEL[rkey].toLowerCase()}`} · lower is better{m === 'ctr' ? ' (here: higher)' : ''} · {conn.tz ? `days in ${conn.tz}` : ''}</div>
      <DayBars pts={pts} format={fmt} color={m === 'ctr' ? 'var(--good)' : 'var(--sky)'} highlight={p.to} />
    </Section>
  );
}

const SORTS = [['spend', 'Spend'], ['cpr', 'Cost/result'], ['ctr', 'CTR']];
function Breakdown({ title, rows, rkey, T, money, ads, parent }) {
  const [sort, setSort] = useState('spend');
  const [all, setAll] = useState(false);
  if (!rows?.length) return null;
  const list = rows.map((r) => derive(r, rkey)).sort((a, b) => (sort === 'spend' ? b.spend - a.spend : sort === 'ctr' ? (b.ctr ?? -1) - (a.ctr ?? -1) : (a.cpr ?? Infinity) - (b.cpr ?? Infinity)));
  const shown = all ? list : list.slice(0, 8);
  const camp = new Map((parent || []).map((c) => [c.id, c.name]));
  const unit = RESULT_SHORT[rkey];
  return (
    <Section title={title} right={<Seg value={sort} onChange={setSort} label={`Sort ${title}`} options={SORTS} />}>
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
                  {fmtInt(r.results)} {unit}s · <b className={tone}>{r.cpr ? `${money(r.cpr)}/${unit}` : `no ${unit}s`}</b> · CTR {fmtPct(r.ctr, 2)} · CPM {money(r.cpm)}
                  {r.frequency != null ? ` · freq ${fmtNum(r.frequency, 1)}` : ''}{r.roas != null ? ` · ROAS ${fmtNum(r.roas, 2)}×` : ''}
                  {camp.size && camp.get(r.campaignId) ? ` · ${camp.get(r.campaignId)}` : ''}
                </small>
              </span>
              <span className="bz-li-amt">{money(r.spend)}<small>{Math.round((r.spend / T.spend) * 100)}%</small></span>
            </div>
          );
        })}
      </div>
      {list.length > 8 && <button className="link" style={{ marginTop: 6 }} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</button>}
    </Section>
  );
}

function Placements({ rows, rkey, T, money }) {
  if (!rows?.length) return null;
  const list = rows.map((r) => derive(r, rkey)).slice(0, 10);
  const unit = RESULT_SHORT[rkey];
  return (
    <Section title="Placements" right={<span className="faint" style={{ fontSize: 12 }}>share of spend</span>}>
      <div className="bz-list">{list.map((r) => (
        <div key={r.name} className="bz-li">
          <span className="bz-li-main">{r.name.replace(/_/g, ' ')}<span className="bz-bar"><i style={{ width: `${(r.spend / T.spend) * 100}%` }} /></span><small>{r.cpr ? `${money(r.cpr)}/${unit}` : `no ${unit}s`} · CTR {fmtPct(r.ctr, 2)} · CPM {money(r.cpm)}</small></span>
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
    <Section title="Age and gender" right={<span className="faint" style={{ fontSize: 12 }}>cost per {unit}</span>}>
      <div className="bz-heat" style={{ gridTemplateColumns: `64px repeat(${genders.length}, minmax(0, 1fr))` }}>
        <span />{genders.map((g) => <b key={g}>{g === 'female' ? 'Women' : g === 'male' ? 'Men' : 'Unknown'}</b>)}
        {ages.map((a) => [
          <b key={a}>{a}</b>,
          ...genders.map((g) => {
            const r = cell(a, g);
            if (!r) return <span key={a + g} className="bz-heat-cell">—</span>;
            const tone = T.cpr && r.cpr ? (r.cpr <= T.cpr * 0.7 ? 'good' : r.cpr >= T.cpr * 1.5 ? 'rose' : '') : '';
            return (
              <span key={a + g} className={`bz-heat-cell ${tone}`} style={{ '--a': max ? (0.12 + 0.6 * (r.spend / max)).toFixed(2) : 0 }} title={`${money(r.spend)} spent · ${fmtInt(r.results)} ${unit}s`}>
                <b>{r.cpr ? money(r.cpr) : '—'}</b><small>{Math.round((r.spend / T.spend) * 100)}%</small>
              </span>
            );
          }),
        ])}
      </div>
      <div className="faint bz-chart-sub" style={{ marginTop: 6 }}>Shading = share of spend · green = 30%+ cheaper than average · red = 50%+ more expensive</div>
    </Section>
  );
}
