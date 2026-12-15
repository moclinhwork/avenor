import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../../ui/Icon.jsx';
import {
  REMINDERS, SUBJECTS, WEEKDAYS, blankDraft, childLabel, draftConflicts, draftFromClass, draftFromOccurrence,
  longDateEn, sameWeek, shortDate, timeRange, validateDraft, weekdayOf,
} from './schedule.js';

const phoneOf = (s) => { const m = /\+?[\d][\d .-]{7,}\d/.exec(s || ''); return m ? m[0].replace(/[ .-]/g, '') : ''; };

/**
 * Add / edit class sheet.
 * target: { kind: 'add', date, childId } | { kind: 'edit', cls, occ }
 * onSave({ mode, draft, classId, origDate }) may throw: the form then stays open with what was typed.
 */
export default function ClassForm({ sched, target, onClose, onSave, onDelete }) {
  const { children } = sched;
  const editing = target.kind === 'edit';
  const recurring = editing && target.cls.repeat;
  // add | series | occurrence. A recurring class asks first (null until the user chooses).
  const [mode, setMode] = useState(!editing ? 'add' : recurring ? null : 'series');
  const [draft, setDraft] = useState(() => (!editing ? blankDraft(target) : recurring ? draftFromOccurrence(target.cls, target.occ) : draftFromClass(target.cls)));
  const [errors, setErrors] = useState({});
  const [conflicts, setConflicts] = useState(null);
  const [ack, setAck] = useState('');
  const [fail, setFail] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const [busy, setBusy] = useState(false);
  const formRef = useRef(null);

  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const choose = (m) => {
    setMode(m); setErrors({}); setConflicts(null); setAck(''); setFail(''); setConfirmDel(false);
    setDraft(m === 'occurrence' ? draftFromOccurrence(target.cls, target.occ) : draftFromClass(target.cls));
  };
  const put = (patch) => {
    setDraft((d) => {
      const n = { ...d, ...patch };
      // One-off class: the weekday and the date move together.
      if (!n.repeat && 'weekday' in patch) n.startDate = sameWeek(n.startDate, Number(patch.weekday));
      if (!n.repeat && 'startDate' in patch && /^\d{4}-\d{2}-\d{2}$/.test(patch.startDate)) n.weekday = weekdayOf(patch.startDate);
      return n;
    });
    setFail('');
    const keys = Object.keys(patch);
    if (keys.some((k) => errors[k] || (k === 'start' && errors.end))) setErrors((e) => { const x = { ...e }; keys.forEach((k) => delete x[k]); if (keys.includes('start')) delete x.end; return x; });
  };

  const meta = { mode, classId: editing ? target.cls.id : undefined, origDate: editing ? target.occ.origDate : undefined };

  const submit = async (e) => {
    e.preventDefault();
    if (!mode || busy) return;
    const errs = validateDraft(draft, mode);
    setErrors(errs);
    if (Object.keys(errs).length) {
      setTimeout(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    const found = draftConflicts(sched, draft, meta);
    const sig = JSON.stringify(draft);
    setConflicts(found);
    if (found.length && ack !== sig) {
      // First time: show which classes overlap. Pressing "Save anyway" saves as is.
      setAck(sig);
      setTimeout(() => formRef.current?.querySelector('.ws-conflict')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 0);
      return;
    }
    setBusy(true);
    try {
      await onSave({ ...meta, draft });
    } catch (err) {
      setFail(err?.message || 'Could not save.');
      setBusy(false);
    }
  };

  const field = (k) => ({ 'aria-invalid': errors[k] ? 'true' : undefined, 'aria-describedby': errors[k] ? `wsf-${k}-err` : undefined });
  const Err = ({ k }) => (errors[k] ? <div id={`wsf-${k}-err`} className="ws-err" role="alert">{errors[k]}</div> : null);
  const phone = phoneOf(draft.teacher);
  const seriesFields = mode !== 'occurrence';
  const title = !editing ? 'Add Class' : 'Edit Class';
  const saveLabel = busy ? 'Saving…' : conflicts?.length && ack === JSON.stringify(draft) ? 'Save anyway' : 'Save';

  return createPortal(
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <form ref={formRef} className="sheet ws-sheet" role="dialog" aria-modal="true" aria-label={title} onSubmit={submit} noValidate>
        <div className="ws-sheet-head">
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" size={18} /></button>
          <h2>{title}</h2>
          <span style={{ width: 40 }} />
        </div>

        {recurring && (
          <div className="ws-series">
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              <span className="ws-lock"><Icon name="lock" size={18} /></span>
              <div>
                <b>From recurring schedule</b>
                <div className="row-sub">This class is part of a weekly recurring series. {target.occ.date !== target.occ.origDate ? '' : `Occurrence on ${longDateEn(target.occ.date)}.`}</div>
              </div>
            </div>
            <div className="ws-series-btns" role="radiogroup" aria-label="What do you want to edit?">
              <button type="button" role="radio" aria-checked={mode === 'occurrence'} className={`ws-pill ${mode === 'occurrence' ? 'on' : ''}`} onClick={() => choose('occurrence')}>Edit this occurrence</button>
              <button type="button" role="radio" aria-checked={mode === 'series'} className={`ws-pill ${mode === 'series' ? 'on' : ''}`} onClick={() => choose('series')}>Edit series</button>
            </div>
            {!mode && <div className="row-sub" style={{ marginTop: 8 }}>Choose one to continue.</div>}
            {mode === 'occurrence' && <div className="row-sub" style={{ marginTop: 8 }}>Only {shortDate(target.occ.origDate)} changes. Other weeks stay as they are.</div>}
            {mode === 'series' && Object.keys(target.cls.exceptions || {}).length > 0 && <div className="row-sub" style={{ marginTop: 8 }}>Changes apply to every week. Occurrences you edited or cancelled before keep their own changes.</div>}
          </div>
        )}

        <fieldset className="ws-fields" disabled={!mode}>
          <div className="ws-f">
            <label htmlFor="wsf-child"><Icon name="user" size={18} />Child</label>
            <div><select id="wsf-child" className="input" value={draft.childId} onChange={(e) => put({ childId: e.target.value })} {...field('childId')}>
              {children.map((c) => <option key={c.id} value={c.id}>{childLabel(children, c.id)}</option>)}
            </select><Err k="childId" /></div>
          </div>
          <div className="ws-f">
            <label htmlFor="wsf-title"><Icon name="pen" size={18} />Title</label>
            <div><input id="wsf-title" className="input" placeholder="e.g. Math with Mr. Huy" value={draft.title} onChange={(e) => put({ title: e.target.value })} {...field('title')} /><Err k="title" /></div>
          </div>
          <div className="ws-f">
            <label htmlFor="wsf-subject"><Icon name="layers" size={18} />Subject / Category</label>
            <div>
              <input id="wsf-subject" className="input" list="wsf-subjects" placeholder="e.g. Math" value={draft.subject} onChange={(e) => put({ subject: e.target.value })} />
              <datalist id="wsf-subjects">{SUBJECTS.map((s) => <option key={s} value={s} />)}</datalist>
            </div>
          </div>
          <div className="ws-f">
            <label htmlFor="wsf-weekday"><Icon name="cal" size={18} />Weekday</label>
            <div><select id="wsf-weekday" className="input" value={draft.weekday} onChange={(e) => put({ weekday: Number(e.target.value) })} {...field('weekday')}>
              {WEEKDAYS.map((w, i) => <option key={w} value={i + 1}>{w}</option>)}
            </select>
            {mode === 'occurrence' && <div className="row-sub" style={{ marginTop: 4 }}>Moves this occurrence within the week of {shortDate(sameWeek(target.occ.origDate, 1))}.</div>}
            <Err k="weekday" /></div>
          </div>
          <div className="ws-f">
            <span className="ws-label"><Icon name="clock" size={18} />Time</span>
            <div>
              <label className="ws-check"><input type="checkbox" checked={!!draft.allDay} onChange={(e) => put({ allDay: e.target.checked })} />All day</label>
              {!draft.allDay && (
                <div className="ws-times">
                  <div className="field"><label htmlFor="wsf-start">Start time</label><input id="wsf-start" type="time" className="input" value={draft.start} onChange={(e) => put({ start: e.target.value })} {...field('start')} /></div>
                  <div className="field"><label htmlFor="wsf-end">End time</label><input id="wsf-end" type="time" className="input" value={draft.end} onChange={(e) => put({ end: e.target.value })} {...field('end')} /></div>
                </div>
              )}
              <Err k="start" /><Err k="end" />
            </div>
          </div>
          <div className="ws-f">
            <label htmlFor="wsf-loc"><Icon name="pin" size={18} />Location</label>
            <div><input id="wsf-loc" className="input" placeholder="e.g. Avenor Learning Center" value={draft.location} onChange={(e) => put({ location: e.target.value })} /></div>
          </div>
          <div className="ws-f">
            <label htmlFor="wsf-teacher"><Icon name="users" size={18} />Teacher / Contact</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input id="wsf-teacher" className="input" placeholder="Name, phone" value={draft.teacher} onChange={(e) => put({ teacher: e.target.value })} />
              {phone && <a className="icon-btn ws-call" href={`tel:${phone}`} aria-label={`Call ${phone}`}><Icon name="phone" size={18} /></a>}
            </div>
          </div>

          {seriesFields && (
            <div className="ws-f ws-repeat">
              <span className="ws-label"><Icon name="repeat" size={18} />Repeat weekly</span>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" role="switch" aria-checked={!!draft.repeat} aria-label="Repeat weekly" className={`bz-switch ${draft.repeat ? 'on' : ''}`} onClick={() => put({ repeat: !draft.repeat })}><i /></button>
              </div>
            </div>
          )}
          {seriesFields && (
            <div className="ws-dates">
              <div className="field"><label htmlFor="wsf-sd">{draft.repeat ? 'Start date' : 'Date'}</label><input id="wsf-sd" type="date" className="input" value={draft.startDate} onChange={(e) => put({ startDate: e.target.value })} {...field('startDate')} /><Err k="startDate" /></div>
              {draft.repeat && <div className="field"><label htmlFor="wsf-ed">End date <span className="faint">(optional)</span></label><input id="wsf-ed" type="date" className="input" value={draft.endDate} min={draft.startDate} onChange={(e) => put({ endDate: e.target.value })} {...field('endDate')} /><Err k="endDate" /></div>}
            </div>
          )}

          <div className="ws-f">
            <label htmlFor="wsf-rem"><Icon name="bell" size={18} />Reminder</label>
            <div><select id="wsf-rem" className="input" value={draft.reminder} onChange={(e) => put({ reminder: e.target.value })}>
              {REMINDERS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select></div>
          </div>
          <div className="ws-f">
            <label htmlFor="wsf-notes"><Icon name="file" size={18} />Notes</label>
            <div><textarea id="wsf-notes" className="input" rows={3} placeholder="e.g., bring textbook, homework, etc." value={draft.notes} onChange={(e) => put({ notes: e.target.value })} /></div>
          </div>
        </fieldset>

        {conflicts?.length > 0 && (
          <div className="ws-conflict" role="alert">
            <Icon name="alert" size={18} />
            <div>
              <b>Schedule overlap</b>
              {conflicts.map((c) => (
                <div key={c.other.key} className="row-sub">
                  Conflicts with “{c.other.title}” ({childLabel(children, c.other.childId)}, {timeRange(c.other)})
                  {c.dates.length === 1 ? ` on ${shortDate(c.dates[0])}` : ` on ${shortDate(c.dates[0])} and ${c.dates.length - 1} more week${c.dates.length > 2 ? 's' : ''}`}.
                </div>
              ))}
              <div className="row-sub" style={{ marginTop: 4 }}>You can change the time, or press “Save anyway”.</div>
            </div>
          </div>
        )}
        {fail && (
          <div className="ws-fail" role="alert"><Icon name="alert" size={18} /><div><b>Couldn’t save.</b> <span className="row-sub">{fail} Your entries are kept. Try again.</span></div></div>
        )}

        <button type="submit" className="btn block ws-save" disabled={!mode || busy}>{saveLabel}</button>

        {editing && mode && (
          confirmDel ? (
            <div className="ws-del-confirm">
              <span>{mode === 'occurrence' ? `Cancel the class on ${shortDate(target.occ.origDate)} only?` : recurring ? 'Delete every class in this series?' : 'Delete this class?'}</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn sm ghost" onClick={() => setConfirmDel(false)}>Keep</button>
                <button type="button" className="btn sm ws-danger" onClick={() => onDelete({ ...meta })}>{mode === 'occurrence' ? 'Cancel occurrence' : 'Delete'}</button>
              </div>
            </div>
          ) : (
            <button type="button" className="btn ghost block ws-del" onClick={() => setConfirmDel(true)}>
              <Icon name="trash" size={16} />{mode === 'occurrence' ? 'Cancel this occurrence' : recurring ? 'Delete series' : 'Delete class'}
            </button>
          )
        )}
      </form>
    </>,
    document.body,
  );
}
