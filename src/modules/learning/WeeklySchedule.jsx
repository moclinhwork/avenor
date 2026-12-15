import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModule, useNotify, useStore } from '../../core/store.jsx';
import { todayIso, uid } from '../../core/format.js';
import Icon from '../../ui/Icon.jsx';
import ClassForm from './ClassForm.jsx';
import {
  WEEKDAYS, addClass, cancelOccurrence, childLabel, childTone, deleteClass, demoClasses, ensureSchedule, findOverlaps,
  mondayOf, occurrencesInRange, plusDays, shortDate, timeRange, updateOccurrence, updateSeries, weekLabel,
} from './schedule.js';

const SUBJECT_ICON = { school: 'home', english: 'book', math: 'ruler', science: 'lab', music: 'play', art: 'pen', sports: 'dumbbell', swimming: 'drop', coding: 'code' };
const iconFor = (o) => SUBJECT_ICON[String(o.subject || '').toLowerCase()] || 'cap';

export default function WeeklySchedule() {
  const [learning, set] = useModule('learning');
  const { sync } = useStore();
  const notify = useNotify();
  const loading = sync === 'connecting';
  const failed = sync === 'error' || sync === 'full';

  // Existing accounts: add an empty schedule once the account data has loaded (never overwrites).
  useEffect(() => {
    if (!loading && ensureSchedule(learning) !== learning) set((s) => ensureSchedule(s));
  }, [loading, learning]); // eslint-disable-line react-hooks/exhaustive-deps

  const sched = learning.schedule && Array.isArray(learning.schedule.classes) ? ensureSchedule(learning).schedule : null;
  const [monday, setMonday] = useState(() => mondayOf(todayIso));
  const [filter, setFilter] = useState('both');
  const [demo, setDemo] = useState(false);
  const [form, setForm] = useState(null);
  const [kids, setKids] = useState(false);

  const sunday = plusDays(monday, 6);
  const real = sched?.classes || [];
  const classes = demo ? [...real, ...demoClasses(monday)] : real;
  const all = useMemo(() => occurrencesInRange(classes, monday, sunday), [classes, monday, sunday]); // eslint-disable-line react-hooks/exhaustive-deps
  const overlaps = useMemo(() => findOverlaps(all), [all]); // overlaps are checked across BOTH children
  const shown = filter === 'both' ? all : all.filter((o) => o.childId === filter);

  if (!sched) {
    return (
      <div className="ws" aria-busy="true">
        <div className="card ws-state"><span className="ws-spin" aria-hidden="true" />Loading schedule…</div>
        {[0, 1, 2].map((i) => <div key={i} className="card ws-skel" aria-hidden="true" />)}
      </div>
    );
  }
  const { children } = sched;

  const commit = (fn) => set((s) => {
    const base = ensureSchedule(s);
    return { ...base, schedule: fn(base.schedule) };
  });

  const save = ({ mode, draft, classId, origDate }) => {
    let msg = 'Class added';
    if (mode === 'add') commit((sc) => addClass(sc, draft, { id: uid() }));
    else if (mode === 'occurrence') { commit((sc) => updateOccurrence(sc, classId, origDate, draft)); msg = `Saved for ${shortDate(origDate)} only`; }
    else {
      let dropped = 0;
      commit((sc) => { const r = updateSeries(sc, classId, draft); dropped = r.dropped; return r.schedule; });
      msg = dropped ? `Series saved · ${dropped} earlier change(s) no longer match and were removed` : 'Class saved';
    }
    setForm(null);
    notify(msg);
  };
  const remove = ({ mode, classId, origDate }) => {
    if (mode === 'occurrence') { commit((sc) => cancelOccurrence(sc, classId, origDate)); notify(`Cancelled for ${shortDate(origDate)}`); }
    else { commit((sc) => deleteClass(sc, classId)); notify('Class deleted'); }
    setForm(null);
  };
  const openAdd = (date) => setForm({ kind: 'add', date, childId: filter === 'both' ? children[0].id : filter });
  const openEdit = (o) => {
    if (o.demo) { notify('Demo classes are a preview only. Add your own class to edit it.'); return; }
    const cls = real.find((c) => c.id === o.classId);
    if (cls) setForm({ kind: 'edit', cls, occ: o });
  };
  const retry = () => set((s) => ({ ...s })); // re-queue the latest data for syncing

  const isEmpty = real.length === 0;
  const thisWeek = monday === mondayOf(todayIso);

  return (
    <div className="ws">
      {failed && (
        <div className="ws-fail" role="alert">
          <Icon name="alert" size={18} />
          <div style={{ flex: 1 }}><b>Couldn’t sync the schedule.</b> <span className="row-sub">Your changes are kept on this device.</span></div>
          <button type="button" className="btn sm ghost" onClick={retry}>Retry</button>
        </div>
      )}

      <div className="ws-week">
        <button type="button" className="icon-btn" aria-label="Previous week" onClick={() => setMonday(plusDays(monday, -7))}><Icon name="chevL" size={18} /></button>
        <label className="ws-week-pick">
          <Icon name="cal" size={17} /><b>{weekLabel(monday)}</b><Icon name="chevD" size={16} />
          <input type="date" aria-label="Go to week" value={monday} onChange={(e) => e.target.value && setMonday(mondayOf(e.target.value))} />
        </label>
        <button type="button" className="icon-btn" aria-label="Next week" onClick={() => setMonday(plusDays(monday, 7))}><Icon name="chevR" size={18} /></button>
      </div>
      {!thisWeek && <div style={{ textAlign: 'center', marginTop: -4 }}><button type="button" className="ws-link" onClick={() => setMonday(mondayOf(todayIso))}>Back to this week</button></div>}

      <div className="ws-filter" role="radiogroup" aria-label="Show classes for">
        <button type="button" role="radio" aria-checked={filter === 'both'} className={`ws-chip ${filter === 'both' ? 'on both' : ''}`} onClick={() => setFilter('both')}><Icon name="users" size={16} />Both</button>
        {children.slice(0, 2).map((c) => (
          <button key={c.id} type="button" role="radio" aria-checked={filter === c.id} className={`ws-chip ${filter === c.id ? `on ${childTone(children, c.id)}` : ''}`} onClick={() => setFilter(c.id)}>
            <i className={`ws-dot ${childTone(children, c.id)}`} />{childLabel(children, c.id)}
          </button>
        ))}
        <button type="button" className="icon-btn ws-kids" aria-label="Edit children's names" onClick={() => setKids(true)}><Icon name="pen" size={15} /></button>
      </div>

      {demo && (
        <div className="ws-demo" role="status">
          <span className="chip amber">DEMO</span>
          <span className="row-sub" style={{ flex: 1 }}>Sample classes for preview. They are not saved to your schedule.</span>
          <button type="button" className="btn sm ghost" onClick={() => setDemo(false)}>Hide</button>
        </div>
      )}
      {isEmpty && !demo && (
        <div className="card ws-empty">
          <span className="icon-tile"><Icon name="cal" /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>No classes yet</b>
            <div className="row-sub">Add each child’s weekly classes to see them by day and catch overlaps.</div>
          </div>
          <div className="ws-empty-btns">
            <button type="button" className="btn sm" onClick={() => openAdd(thisWeek ? todayIso : monday)}><Icon name="plus" size={15} />Add class</button>
            <button type="button" className="btn sm ghost" onClick={() => setDemo(true)}>Preview demo</button>
          </div>
        </div>
      )}

      {WEEKDAYS.map((name, i) => {
        const date = plusDays(monday, i);
        const items = shown.filter((o) => o.date === date);
        const isToday = date === todayIso;
        const dayConflicts = items.filter((o) => overlaps.has(o.key));
        return (
          <section key={date} className={`card ws-day ${isToday ? 'today' : ''}`} aria-label={`${name} ${shortDate(date)}`}>
            <div className="ws-day-head">
              <h3>{name}</h3><span className="muted">{shortDate(date)}</span>
              {isToday && <span className="chip mint">Today</span>}
              <button type="button" className="ws-add" onClick={() => openAdd(date)} aria-label={`Add class on ${name}`}>+ Add</button>
            </div>
            {items.length === 0 ? (
              <div className="ws-none">No classes. Tap “+ Add” to plan one.</div>
            ) : (
              <div className="ws-list">
                {items.map((o) => {
                  const tone = childTone(children, o.childId);
                  const clash = overlaps.has(o.key);
                  return (
                    <button type="button" key={o.key} className={`ws-item ${tone} ${clash ? 'clash' : ''}`} onClick={() => openEdit(o)} aria-label={`${o.title}, ${childLabel(children, o.childId)}, ${timeRange(o)}${o.recurring ? ', from recurring schedule' : ''}${clash ? ', overlaps another class' : ''}. Edit`}>
                      <span className="ws-lockcol" title={o.recurring ? 'From recurring schedule' : undefined}>{o.recurring && <Icon name="lock" size={15} />}</span>
                      <span className={`ws-time num ${o.allDay ? 'allday' : ''}`}>{o.allDay ? '' : o.start}</span>
                      <span className={`ws-ico ${tone}`}><Icon name={iconFor(o)} size={17} /></span>
                      <span className="ws-main">
                        <span className="ws-title">{o.title}{o.demo && <span className="chip amber ws-mini">DEMO</span>}{o.modified && <span className="chip ws-mini">Changed</span>}</span>
                        <span className="row-sub">
                          {timeRange(o)}
                          {filter === 'both' && <> · <i className={`ws-dot ${tone}`} />{childLabel(children, o.childId)}</>}
                          {o.location ? ` · ${o.location}` : ''}
                        </span>
                      </span>
                      <span className="ws-pen"><Icon name="pen" size={16} /></span>
                    </button>
                  );
                })}
              </div>
            )}
            {dayConflicts.length > 0 && (
              <div className="ws-conflict" role="note">
                <Icon name="alert" size={18} />
                <div>
                  <b>Schedule overlap</b>
                  {pairs(dayConflicts, overlaps).map(([a, b]) => (
                    <div key={a.key + b.key} className="row-sub">
                      “{a.title}” ({childLabel(children, a.childId)}, {timeRange(a)}) conflicts with “{b.title}” ({childLabel(children, b.childId)}, {timeRange(b)}).
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        );
      })}

      {form && <ClassForm sched={sched} target={form} onClose={() => setForm(null)} onSave={save} onDelete={remove} />}
      {kids && <ChildrenSheet children={children} onClose={() => setKids(false)} onSave={(list) => { commit((sc) => ({ ...sc, children: sc.children.map((c) => ({ ...c, name: list.find((x) => x.id === c.id)?.name ?? c.name })) })); setKids(false); notify('Names saved'); }} />}
    </div>
  );
}

// Each conflicting pair once (when filtered to one child, the other side may be the other child's class).
function pairs(items, overlaps) {
  const seen = new Set();
  const out = [];
  items.forEach((a) => (overlaps.get(a.key) || []).forEach((b) => {
    const k = [a.key, b.key].sort().join('|');
    if (!seen.has(k)) { seen.add(k); out.push([a, b]); }
  }));
  return out;
}

function ChildrenSheet({ children, onClose, onSave }) {
  const [list, setList] = useState(children.map((c) => ({ id: c.id, name: c.name || '' })));
  return createPortal(
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <form className="sheet ws-sheet" role="dialog" aria-modal="true" aria-label="Children" onSubmit={(e) => { e.preventDefault(); onSave(list.map((c) => ({ ...c, name: c.name.trim() }))); }}>
        <div className="ws-sheet-head">
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" size={18} /></button>
          <h2>Children</h2><span style={{ width: 40 }} />
        </div>
        <p className="row-sub" style={{ marginTop: 0 }}>Names shown on the schedule. Leave empty to show “Child 1” / “Child 2”.</p>
        <div style={{ display: 'grid', gap: 12 }}>
          {list.map((c, i) => (
            <div className="field" key={c.id}>
              <label htmlFor={`ws-kid-${c.id}`}><i className={`ws-dot ${i % 2 ? 'c2' : 'c1'}`} />Child {i + 1}</label>
              <input id={`ws-kid-${c.id}`} className="input" placeholder={`Child ${i + 1}`} value={c.name} onChange={(e) => setList(list.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)))} />
            </div>
          ))}
        </div>
        <button type="submit" className="btn block ws-save">Save</button>
      </form>
    </>,
    document.body,
  );
}
