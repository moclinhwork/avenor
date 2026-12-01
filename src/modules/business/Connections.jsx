import { useEffect, useState } from 'react';
import Icon from '../../ui/Icon.jsx';
import { SERVER } from '../../core/platform.js';
import { createConnection, deleteConnection, getServerKeys, listAccounts, setServerKey, startOAuth, syncConnection } from './api.js';
import { ago, fmtStamp } from './metrics.js';
import { Confirm, StateBox, StatusChip, TYPE_ICON, TYPE_LABEL } from './ui.jsx';

const ORDER = ['sales', 'google_ads', 'meta_ads', 'ga4', 'youtube', 'tiktok'];
const WHAT = {
  sales: 'Revenue, orders, order status and best sellers from sales.moclinh.vn (read-only).',
  google_ads: 'Spend, impressions, clicks, CTR, CPC and conversions. Read-only access (adwords scope).',
  meta_ads: 'Spend, impressions, clicks, CTR, CPC, purchases and messaging conversations. Permission: ads_read.',
  ga4: 'Active users, sessions, views, engagement, traffic sources, landing pages and key events. Permission: analytics.readonly.',
  youtube: 'Views, watch time, subscribers gained and lost, top videos. Permissions: youtube.readonly, yt-analytics.readonly.',
  tiktok: 'Followers, likes, video count and stats of videos posted. Scopes: user.info.basic, user.info.profile, user.info.stats, video.list.',
};
const SETUP = {
  sales: 'Mount the Sales data folder into Avenor (SALES_DATA_DIR in /opt/avenor/.env, default /opt/sothuchi/data) and run deploy/install.sh.',
  google_ads: 'Create a Google OAuth client (no developer token needed), then paste its keys under Server keys at the bottom of this page.',
  meta_ads: 'Create a Meta app with Facebook Login (ads_read) or a System User token, then paste its keys under Server keys at the bottom of this page.',
  ga4: 'Create a Google OAuth client with the Analytics Data API enabled, then paste its keys under Server keys at the bottom of this page.',
  youtube: 'Create a Google OAuth client with YouTube Data API v3 and YouTube Analytics API enabled, then paste its keys under Server keys at the bottom of this page.',
  tiktok: 'Create a TikTok app with Login Kit and Display API, then paste its keys under Server keys at the bottom of this page.',
};
const OAUTH_ERR = { denied: 'You cancelled the permission screen.', scope: 'Not all read permissions were granted. Try again and allow every requested permission.', token: 'The provider did not confirm the sign-in. Try again.', state: 'The sign-in came back in a different browser or took too long. Start Connect and finish it in the same browser (on a phone, open avenor.moclinh.vn in the browser instead of the home-screen app).', not_configured: 'This source is not set up on the server yet.', client: 'The provider rejected the Client ID or secret saved on the server. Paste them again under Server keys below, then connect again.' };

export default function Connections({ ctx }) {
  const { params, nav, connsState, providers, demo, notify } = ctx;
  const back = () => (history.length > 1 ? history.back() : nav({ v: 'settings' }, true));
  const pick = params.cred && params.type ? { type: params.type, cred: params.cred } : params.add === 'sales' ? null : null;
  const [picking, setPicking] = useState(pick);
  const [busy, setBusy] = useState({});
  const [confirm, setConfirm] = useState(null);
  const err = params.err ? OAUTH_ERR[params.err] || 'Connecting did not finish.' : '';

  useEffect(() => { if (params.cred && params.type) setPicking({ type: params.type, cred: params.cred }); }, [params.cred, params.type]);
  const clearQuery = () => nav({ v: 'connections' }, true);

  const run = async (key, fn, ok) => {
    setBusy((b) => ({ ...b, [key]: true }));
    try { const r = await fn(); if (ok) notify(typeof ok === 'function' ? ok(r) : ok); }
    catch (e) { notify(e.code === 'business_forbidden' ? 'Not allowed' : 'Something went wrong, try again'); }
    setBusy((b) => ({ ...b, [key]: false }));
  };
  const connect = (type) => {
    if (demo) return notify('Demo mode: connecting is disabled');
    if (type === 'sales') return setPicking({ type: 'sales' });
    const pv = providers[type];
    startOAuth(pv.provider, type);
  };
  const sync = (c) => run(`s${c.id}`, () => syncConnection(c.id, true), (r) => (r.ok ? 'Sync finished' : r.error === 'too_soon' ? `Please wait ${r.retryIn}s before syncing again` : r.error === 'needs_auth' ? 'Needs authorization: reconnect' : 'Sync failed, last data kept'));
  const reconnect = (c) => (c.type === 'sales' ? sync(c) : startOAuth(providers[c.type]?.provider, c.type));

  const list = ctx.conns;
  return (
    <div className="bz-stack">
      <div className="ac-top"><button className="bare-btn" onClick={back} aria-label="Back"><Icon name="back" size={22} /></button></div>
      <h1 className="ac-h1">Connections</h1>
      <p className="muted" style={{ marginTop: -6 }}>Data is read through the Avenor server. Tokens stay on the server and are only used to read reports.</p>
      {demo && <div className="bz-demo"><Icon name="alert" size={14} /><span><b>Demo mode.</b> These connections are samples.</span></div>}
      {!SERVER && <div className="bz-note">Connections work on the Avenor server version (avenor.moclinh.vn).</div>}
      {err && <div className="bz-note rose"><Icon name="alert" size={13} />{TYPE_LABEL[params.type] || ''}: {err} <button className="link" onClick={clearQuery}>Dismiss</button></div>}
      {connsState.loading && !connsState.data ? <StateBox kind="loading" /> : connsState.error && !connsState.data ? <StateBox kind="error" title="Couldn't load connections" action="Retry" onAction={connsState.reload} /> : ORDER.map((type) => {
        const pv = providers[type] || {};
        const mine = list.filter((c) => c.type === type);
        return (
          <section key={type} className="card bz-card" id={`conn-${type}`}>
            <div className="bz-card-head">
              <h3><Icon name={TYPE_ICON[type]} size={16} /> {TYPE_LABEL[type]}</h3>
              {!mine.length && <StatusChip status="not_connected" />}
            </div>
            <p className="faint" style={{ fontSize: 12.5, margin: '0 0 10px' }}>{WHAT[type]}</p>
            {mine.map((c) => (
              <div key={c.id} className={`bz-conn ${params.id === c.id ? 'hl' : ''}`}>
                <div className="bz-conn-top">
                  <span className="bz-li-main">{c.name}<small>{c.accountName || c.accountId}{c.currency ? ` · ${c.currency}` : ''}{c.tz ? ` · ${c.tz}` : ''}</small></span>
                  <StatusChip status={busy[`s${c.id}`] ? 'syncing' : c.status} />
                </div>
                <div className="bz-conn-meta faint">
                  <span>Last successful sync: {c.lastOk ? `${fmtStamp(c.lastOk)} (${ago(c.lastOk)})` : 'never'}</span>
                  {c.syncEveryH ? <span>Auto sync every {c.syncEveryH} h{c.type === 'youtube' ? ' · data 2–3 days late' : ''}{c.snapshot ? ' · daily snapshot' : ''}</span> : <span>Read live from Sales, cached 1 min</span>}
                  {c.error && <span className="rose">{c.error}</span>}
                </div>
                <div className="bz-conn-actions">
                  <button className="btn sm ghost" disabled={busy[`s${c.id}`] || demo} onClick={() => sync(c)}><Icon name="refresh" size={13} />{c.type === 'sales' ? 'Test' : 'Sync now'}</button>
                  {c.type !== 'sales' && <button className="btn sm ghost" disabled={demo} onClick={() => reconnect(c)}><Icon name="link" size={13} />Reconnect</button>}
                  {c.type !== 'sales' && <button className="btn sm ghost" disabled={demo} onClick={() => connect(type)}>Choose another account</button>}
                  <button className="btn sm ghost danger" disabled={demo} onClick={() => setConfirm(c)}>Disconnect</button>
                </div>
              </div>
            ))}
            {pv.configured === false ? (
              <div className="bz-setup">
                <b>Server setup needed</b>
                <p>{SETUP[type]}</p>
                {pv.missing?.length > 0 && <p className="faint">Missing: {pv.missing.join(', ')}</p>}
              </div>
            ) : (type !== 'sales' || !mine.length) && (
              <button className="btn sm" style={{ marginTop: mine.length ? 10 : 0 }} onClick={() => connect(type)} disabled={demo}><Icon name="plus" size={14} />{mine.length ? 'Add another' : 'Connect'}</button>
            )}
          </section>
        );
      })}
      {SERVER && !demo && <ServerKeys notify={notify} open={params.err === 'client' || Object.values(providers).some((p) => p.configured === false && p.provider)} />}
      {picking && <Picker key={`${picking.type}${picking.cred || ''}`} pick={picking} onClose={() => { setPicking(null); clearQuery(); }} notify={notify} existing={list} />}
      {confirm && <Confirm text={`Disconnect ${confirm.name}? Saved numbers for it are deleted; you can connect again later.`} yes="Disconnect" danger onNo={() => setConfirm(null)} onYes={() => { const c = confirm; setConfirm(null); run(`d${c.id}`, () => deleteConnection(c.id), 'Disconnected'); }} />}
    </div>
  );
}

// Chọn tài khoản / property / kênh sau khi cấp quyền.
function Picker({ pick, onClose, notify, existing }) {
  const [st, setSt] = useState({ loading: true, accounts: [], error: null, info: null, detail: null });
  const [sel, setSel] = useState(null);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    listAccounts(pick.type, pick.cred).then((r) => {
      setSt({ loading: false, accounts: r.accounts || [], error: r.error || null, detail: r.detail || null });
      const first = (r.accounts || []).find((a) => !existing.some((c) => c.type === pick.type && c.accountId === a.id)) || r.accounts?.[0];
      if (first) { setSel(first.id); setName(defName(pick.type, first)); }
    }, (e) => setSt({ loading: false, accounts: [], error: e.code || 'error' }));
  }, []);
  const acc = st.accounts.find((a) => a.id === sel);
  const save = async () => {
    if (!acc || saving) return;
    setSaving(true);
    try {
      await createConnection({ type: pick.type, cred: pick.cred, accountId: acc.id, accountName: acc.name, name: name.trim() || defName(pick.type, acc), tz: acc.tz, currency: acc.currency, meta: acc.meta });
      notify(pick.type === 'sales' ? 'Sales connected' : 'Connected. First sync started');
      onClose();
    } catch (e) { notify(e.code === 'sales_db_missing' || e.code === 'sales_db_unreadable' ? 'Avenor cannot read the Sales data yet' : 'Could not connect, try again'); }
    setSaving(false);
  };
  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" role="dialog" aria-label={`Choose ${TYPE_LABEL[pick.type]} account`}>
        <div className="sheet-grip" />
        <h3 style={{ fontSize: 17, marginBottom: 10 }}>{pick.type === 'sales' ? 'Connect Sales' : `Choose ${pick.type === 'ga4' ? 'a property' : pick.type === 'youtube' || pick.type === 'tiktok' ? 'a channel' : 'an ad account'}`}</h3>
        {st.loading ? <StateBox kind="loading" />
          : st.error ? <StateBox kind="error" title="Couldn't list accounts" text={st.error === 'needs_auth' ? `Access was not granted or has expired. Connect again.${st.detail ? ` Google said: ${st.detail}` : ''}` : st.error === 'sales_db_missing' ? `Sales database not found in the container (${st.detail}). See the VPS setup steps.` : st.error === 'sales_db_unreadable' ? 'Avenor has no read permission on the Sales database. See the VPS setup steps.' : st.error} />
            : !st.accounts.length ? <StateBox kind="empty" title="No accounts found" text="This login has no accounts Avenor can read. Sign in with another account." />
              : (
                <div className="bz-pick">
                  {st.accounts.map((a) => {
                    const taken = existing.some((c) => c.type === pick.type && c.accountId === a.id);
                    return (
                      <label key={a.id} className={`bz-pick-row ${sel === a.id ? 'on' : ''}`}>
                        <input type="radio" name="acc" checked={sel === a.id} onChange={() => { setSel(a.id); setName(defName(pick.type, a)); }} />
                        <span className="bz-li-main">{a.name}<small>{a.id}{a.currency ? ` · ${a.currency}` : ''}{a.tz ? ` · ${a.tz}` : ''}{a.inactive ? ' · inactive' : ''}{taken ? ' · already connected' : ''}{a.error ? ` · ${a.error}` : ''}</small></span>
                      </label>
                    );
                  })}
                  {acc?.info && <div className="bz-note">Reads table <b>{acc.info.orders}</b>{acc.info.items ? <> and order lines <b>{acc.info.items}</b></> : ' (no order-line table found, best sellers hidden)'}. Not counted in revenue: {acc.info.exclude.join(', ')}.</div>}
                  <div className="field"><label htmlFor="bz-name">Display name</label><input id="bz-name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></div>
                  <button className="btn block" disabled={!acc || saving} onClick={save}>{saving ? 'Connecting…' : 'Connect'}</button>
                </div>
              )}
        <button className="btn ghost block" style={{ marginTop: 8 }} onClick={onClose}>Cancel</button>
      </div>
    </>
  );
}
const defName = (type, a) => (type === 'sales' ? 'Mộc Linh Sales' : `${TYPE_LABEL[type]} · ${a.name}`).slice(0, 80);

// Khoá máy chủ: dán Client ID / secret ngay trên web (gửi qua HTTPS, lưu mã hoá trên máy chủ, không bao giờ hiện lại khoá bí mật).
const GROUP = { google: 'Google (Ads, GA4, YouTube)', meta: 'Meta Ads', tiktok: 'TikTok' };
function ServerKeys({ notify, open }) {
  const [st, setSt] = useState({ loading: true, keys: [], error: null });
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState('');
  const load = () => getServerKeys().then((r) => setSt({ loading: false, keys: r.keys || [], error: null }), (e) => setSt({ loading: false, keys: [], error: e.code || 'error' }));
  useEffect(() => { load(); }, []);
  const save = async (k, value) => {
    setSaving(k);
    try {
      const r = await setServerKey(k.key, value);
      setSt({ loading: false, keys: r.keys || [], error: null });
      setDraft((d) => ({ ...d, [k.key]: '' }));
      notify(value ? `${k.label} saved` : `${k.label} cleared`);
    } catch (e) { notify(e.code === 'bad_value' ? 'Remove spaces or line breaks and try again' : 'Could not save, try again'); }
    setSaving('');
  };
  return (
    <details className="card bz-card" open={open}>
      <summary style={{ cursor: 'pointer' }}><h3 style={{ display: 'inline' }}><Icon name="key" size={16} /> Server keys</h3></summary>
      <p className="faint" style={{ fontSize: 12.5, margin: '8px 0 10px' }}>Paste the keys from Google Cloud, Meta or TikTok here instead of typing them on the server console. They are sent over HTTPS and stored encrypted on the Avenor server. Secrets are never shown again; a key saved here replaces the one in the server's .env.</p>
      {st.loading ? <StateBox kind="loading" /> : st.error ? <StateBox kind="error" title="Couldn't load server keys" action="Retry" onAction={load} /> : Object.keys(GROUP).map((g) => (
        <div key={g} style={{ display: 'grid', gap: 10, marginBottom: 14 }}>
          <b style={{ fontSize: 13 }}>{GROUP[g]}</b>
          {st.keys.filter((k) => k.group === g).map((k) => (
            <div key={k.key} className="field">
              <label htmlFor={`sk-${k.key}`}>{k.label} <span className="faint" style={{ fontWeight: 400 }}>{k.set ? (k.secret ? '· saved' : '') : '· not set'}{k.source === 'env' ? ' (from .env)' : ''}</span></label>
              {!k.secret && k.value && <small className="faint" style={{ overflowWrap: 'anywhere' }}>Current: {k.value}</small>}
              <div style={{ display: 'flex', gap: 6 }}>
                <input id={`sk-${k.key}`} className="input" style={{ flex: 1, minWidth: 0 }} type={k.secret ? 'password' : 'text'} name={`avenor-server-key-${k.key}`} autoComplete={k.secret ? 'new-password' : 'off'} data-lpignore="true" data-1p-ignore="true" spellCheck={false} placeholder={k.secret ? (k.set ? 'Paste a new value to replace' : 'Paste here') : 'Paste here'} value={draft[k.key] || ''} onChange={(e) => setDraft((d) => ({ ...d, [k.key]: e.target.value.trim() }))} />
                <button className="btn sm" disabled={!draft[k.key] || saving === k.key} onClick={() => save(k, draft[k.key])}>Save</button>
              </div>
              {k.source === 'web' && <button className="link" style={{ justifySelf: 'start', fontSize: 12 }} disabled={saving === k.key} onClick={() => save(k, '')}>Clear the value saved here</button>}
            </div>
          ))}
        </div>
      ))}
    </details>
  );
}
