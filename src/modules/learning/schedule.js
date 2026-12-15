// Weekly Schedule (Learning → Weekly Schedule): class schedule for the two children.
// Pure functions only, so the logic can be tested with `node --test` (tests/learning-schedule.test.mjs).
//
// Data lives in the Learning slice: learning.schedule = { version, children, classes }.
//  - children: [{ id, name }] — child profiles; an empty name shows as "Child 1" / "Child 2".
//  - classes:  one record per class. A weekly series has repeat: true and keeps per-date
//    exceptions: exceptions['YYYY-MM-DD'] = { cancelled: true } or { ...changed fields, date? }.
//    The key is always the ORIGINAL date of that occurrence, so editing one occurrence never
//    shifts the rest of the series.

export const SCHEDULE_VERSION = 1;
export const DEFAULT_CHILDREN = [{ id: 'child1', name: '' }, { id: 'child2', name: '' }];
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const SUBJECTS = ['School', 'English', 'Math', 'Science', 'Vietnamese', 'Music', 'Art', 'Sports', 'Swimming', 'Coding', 'Other'];
export const REMINDERS = [
  { value: '', label: 'No reminder' }, { value: '10', label: '10 minutes before' }, { value: '15', label: '15 minutes before' },
  { value: '30', label: '30 minutes before' }, { value: '60', label: '1 hour before' }, { value: '1440', label: '1 day before' },
];
// Fields one occurrence may override (the rest belong to the series).
const OCC_FIELDS = ['childId', 'title', 'subject', 'allDay', 'start', 'end', 'location', 'teacher', 'reminder', 'notes'];
const DATA_FIELDS = [...OCC_FIELDS, 'weekday', 'repeat', 'startDate', 'endDate'];

/* ---------- dates & times (local dates as YYYY-MM-DD, no time zones involved) ---------- */
const pad = (n) => String(n).padStart(2, '0');
export const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dateOf = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const plusDays = (s, n) => { const d = dateOf(s); d.setDate(d.getDate() + n); return isoOf(d); };
/** 1 = Monday … 7 = Sunday */
export const weekdayOf = (s) => ((dateOf(s).getDay() + 6) % 7) + 1;
export const mondayOf = (s) => plusDays(s, 1 - weekdayOf(s));
export const toMin = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
/** Date in the same Monday–Sunday week as `s` that falls on `weekday`. */
export const sameWeek = (s, weekday) => plusDays(mondayOf(s), weekday - 1);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const shortDate = (s) => { const d = dateOf(s); return `${MONTHS[d.getMonth()]} ${d.getDate()}`; };
export const longDateEn = (s) => { const d = dateOf(s); return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`; };
export function weekLabel(monday) {
  const a = dateOf(monday); const b = dateOf(plusDays(monday, 6));
  if (a.getMonth() === b.getMonth()) return `${MONTHS[a.getMonth()]} ${a.getDate()}–${b.getDate()}`;
  return `${MONTHS[a.getMonth()]} ${a.getDate()} – ${MONTHS[b.getMonth()]} ${b.getDate()}`;
}
export const timeRange = (o) => (o.allDay ? 'All day' : `${o.start} – ${o.end}`);

/* ---------- children ---------- */
export function childLabel(children, id) {
  const i = children.findIndex((c) => c.id === id);
  if (i < 0) return 'Unknown child';
  return (children[i].name || '').trim() || `Child ${i + 1}`;
}
/** Colour slot for a child: 0 → rust (accent), 1 → sage. */
export const childTone = (children, id) => (Math.max(0, children.findIndex((c) => c.id === id)) % 2 === 0 ? 'c1' : 'c2');

/* ---------- migration: add an empty schedule to existing Learning data, never overwrite ---------- */
export const emptySchedule = () => ({ version: SCHEDULE_VERSION, children: DEFAULT_CHILDREN.map((c) => ({ ...c })), classes: [] });
export function ensureSchedule(slice) {
  const s = slice?.schedule;
  if (s && Array.isArray(s.classes) && Array.isArray(s.children) && s.children.length >= 2 && s.version === SCHEDULE_VERSION) return slice;
  if (s && Array.isArray(s.classes)) {
    // Keep every existing class; only fill in what is missing.
    const children = Array.isArray(s.children) ? [...s.children] : [];
    DEFAULT_CHILDREN.forEach((c) => { if (!children.some((x) => x.id === c.id)) children.push({ ...c }); });
    return { ...slice, schedule: { ...s, version: SCHEDULE_VERSION, children, classes: s.classes.map((c) => ({ exceptions: {}, ...c })) } };
  }
  return { ...slice, schedule: emptySchedule() };
}

/* ---------- occurrences ---------- */
export const isOccurrence = (cls, date) => (cls.repeat
  ? weekdayOf(date) === Number(cls.weekday) && date >= cls.startDate && (!cls.endDate || date <= cls.endDate)
  : date === cls.startDate);

function occ(cls, origDate, ex) {
  const { cancelled, date, ...over } = ex || {};
  const o = { ...cls, ...over };
  return {
    key: `${cls.id}@${origDate}`, classId: cls.id, origDate, date: date || origDate,
    childId: o.childId, title: o.title, subject: o.subject, allDay: !!o.allDay, start: o.start, end: o.end,
    location: o.location, teacher: o.teacher, reminder: o.reminder, notes: o.notes,
    recurring: !!cls.repeat, modified: !!ex && !cancelled, demo: !!cls.demo,
  };
}

/** All occurrences with from <= date <= to (inclusive), sorted by date then time. */
export function occurrencesInRange(classes, from, to) {
  const out = [];
  classes.forEach((cls) => {
    if (!cls.repeat) {
      if (cls.startDate >= from && cls.startDate <= to) out.push(occ(cls, cls.startDate));
      return;
    }
    const ex = cls.exceptions || {};
    const lo = cls.startDate > from ? cls.startDate : from;
    const hi = cls.endDate && cls.endDate < to ? cls.endDate : to;
    if (lo <= hi) {
      let d = plusDays(lo, (Number(cls.weekday) - weekdayOf(lo) + 7) % 7);
      for (; d <= hi; d = plusDays(d, 7)) {
        const e = ex[d];
        if (e?.cancelled || (e?.date && e.date !== d)) continue; // cancelled, or moved elsewhere
        out.push(occ(cls, d, e));
      }
    }
    // Occurrences moved INTO the range from another date of the same series.
    Object.entries(ex).forEach(([orig, e]) => {
      if (!e?.cancelled && e?.date && e.date !== orig && e.date >= from && e.date <= to && isOccurrence(cls, orig)) out.push(occ(cls, orig, e));
    });
  });
  return out.sort((a, b) => a.date.localeCompare(b.date) || (b.allDay - a.allDay) || toMin(a.start) - toMin(b.start) || a.title.localeCompare(b.title));
}

/** Pairs of timed occurrences on the same date whose intervals intersect (touching ends do not count).
 *  All-day items (e.g. "School") are not checked. Returns Map key → [other occurrences]. */
export function findOverlaps(list) {
  const map = new Map();
  const byDate = {};
  list.forEach((o) => { if (!o.allDay && toMin(o.end) > toMin(o.start)) (byDate[o.date] ||= []).push(o); });
  Object.values(byDate).forEach((arr) => {
    for (let i = 0; i < arr.length; i += 1) {
      for (let j = i + 1; j < arr.length; j += 1) {
        const a = arr[i]; const b = arr[j];
        if (toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end)) {
          if (!map.has(a.key)) map.set(a.key, []);
          if (!map.has(b.key)) map.set(b.key, []);
          map.get(a.key).push(b); map.get(b.key).push(a);
        }
      }
    }
  });
  return map;
}

/* ---------- form drafts ---------- */
export function blankDraft({ childId = 'child1', date }) {
  return {
    childId, title: '', subject: '', weekday: weekdayOf(date), allDay: false, start: '', end: '', location: '', teacher: '',
    repeat: true, startDate: date, endDate: '', reminder: '', notes: '',
  };
}
export function draftFromClass(cls) {
  const d = {};
  DATA_FIELDS.forEach((k) => { d[k] = cls[k] ?? (k === 'allDay' || k === 'repeat' ? false : ''); });
  d.weekday = Number(cls.weekday) || weekdayOf(cls.startDate);
  return d;
}
export function draftFromOccurrence(cls, o) {
  const d = draftFromClass(cls);
  OCC_FIELDS.forEach((k) => { d[k] = o[k] ?? d[k]; });
  d.weekday = weekdayOf(o.date);
  return d;
}

/** Field errors (empty object = valid). mode: 'add' | 'series' | 'occurrence'. */
export function validateDraft(d, mode = 'add') {
  const e = {};
  if (!d.childId) e.childId = 'Choose a child.';
  if (!String(d.title || '').trim()) e.title = 'Title is required.';
  if (!(Number(d.weekday) >= 1 && Number(d.weekday) <= 7)) e.weekday = 'Choose a weekday.';
  if (!d.allDay) {
    if (Number.isNaN(toMin(d.start))) e.start = 'Start time is required.';
    if (Number.isNaN(toMin(d.end))) e.end = 'End time is required.';
    if (!e.start && !e.end && toMin(d.end) <= toMin(d.start)) e.end = 'End time must be after start time.';
  }
  if (mode !== 'occurrence') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.startDate || '')) e.startDate = 'Start date is required.';
    if (d.repeat && d.endDate && d.startDate && d.endDate < d.startDate) e.endDate = 'End date must be on or after the start date.';
  }
  return e;
}

function clean(d) {
  const c = {};
  DATA_FIELDS.forEach((k) => { c[k] = typeof d[k] === 'string' ? d[k].trim() : d[k]; });
  c.weekday = Number(d.weekday);
  c.allDay = !!d.allDay; c.repeat = !!d.repeat;
  if (c.allDay) { c.start = ''; c.end = ''; }
  if (!c.repeat) { c.endDate = ''; c.startDate = sameWeek(c.startDate, c.weekday); } // one-off: the date is the class day
  return c;
}

/* ---------- edits (all return a NEW schedule object) ---------- */
export function addClass(sched, draft, { id, now = new Date().toISOString() }) {
  const cls = { id, ...clean(draft), exceptions: {}, created: now, updated: now };
  return { ...sched, classes: [...sched.classes, cls] };
}

/** Edit the whole series. Exceptions that still fall on a date of the new pattern are kept;
 *  the ones that no longer match (weekday/date range changed, or repeat turned off) are removed.
 *  Returns { schedule, dropped }. */
export function updateSeries(sched, id, draft, { now = new Date().toISOString() } = {}) {
  let dropped = 0;
  const classes = sched.classes.map((cls) => {
    if (cls.id !== id) return cls;
    const next = { ...cls, ...clean(draft), updated: now };
    const exceptions = {};
    Object.entries(cls.exceptions || {}).forEach(([k, v]) => { if (next.repeat && isOccurrence(next, k)) exceptions[k] = v; else dropped += 1; });
    next.exceptions = exceptions;
    return next;
  });
  return { schedule: { ...sched, classes }, dropped };
}

/** Edit one occurrence of a series (the date it is moved to stays inside the same week). */
export function updateOccurrence(sched, id, origDate, draft, { now = new Date().toISOString() } = {}) {
  const classes = sched.classes.map((cls) => {
    if (cls.id !== id) return cls;
    if (!cls.repeat) return { ...cls, ...clean({ ...draftFromClass(cls), ...pick(draft, OCC_FIELDS), weekday: draft.weekday, startDate: sameWeek(origDate, Number(draft.weekday)) }), updated: now };
    const c = clean({ ...draftFromClass(cls), ...pick(draft, OCC_FIELDS) });
    const over = {};
    OCC_FIELDS.forEach((k) => { if ((c[k] ?? '') !== (cls[k] ?? (k === 'allDay' ? false : ''))) over[k] = c[k]; });
    const date = sameWeek(origDate, Number(draft.weekday));
    if (date !== origDate) over.date = date;
    const exceptions = { ...(cls.exceptions || {}) };
    if (Object.keys(over).length) exceptions[origDate] = over; else delete exceptions[origDate];
    return { ...cls, exceptions, updated: now };
  });
  return { ...sched, classes };
}
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));

export function cancelOccurrence(sched, id, origDate, { now = new Date().toISOString() } = {}) {
  return {
    ...sched,
    classes: sched.classes.map((cls) => (cls.id === id ? { ...cls, exceptions: { ...(cls.exceptions || {}), [origDate]: { cancelled: true } }, updated: now } : cls)),
  };
}
export const deleteClass = (sched, id) => ({ ...sched, classes: sched.classes.filter((c) => c.id !== id) });

/** Conflicts the draft would create, checked against both children's classes.
 *  Series are checked over their date range (at most 26 weeks ahead). Returns a list of
 *  { other, dates } grouped by the other class, for the warning in the form. */
export function draftConflicts(sched, draft, { mode, classId, origDate }) {
  const TMP = '__draft__';
  const c = clean(draft);
  let classes;
  let from; let to;
  if (mode === 'occurrence') {
    classes = updateOccurrence(sched, classId, origDate, draft).classes;
    from = sameWeek(origDate, 1); to = plusDays(from, 6);
  } else {
    const others = sched.classes.filter((x) => x.id !== classId);
    classes = [...others, { id: mode === 'series' ? classId : TMP, ...c, exceptions: mode === 'series' ? sched.classes.find((x) => x.id === classId)?.exceptions || {} : {} }];
    from = c.startDate; to = c.repeat ? (c.endDate || plusDays(from, 26 * 7)) : from;
    if (to > plusDays(from, 26 * 7)) to = plusDays(from, 26 * 7);
  }
  const mine = mode === 'add' ? TMP : classId;
  const all = occurrencesInRange(classes, from, to);
  const ov = findOverlaps(all);
  const groups = new Map();
  all.filter((o) => o.classId === mine && (mode !== 'occurrence' || o.origDate === origDate)).forEach((o) => {
    (ov.get(o.key) || []).forEach((other) => {
      if (other.classId === mine) return;
      const g = groups.get(other.classId + other.start + other.end + other.title) || { other, dates: [] };
      g.dates.push(o.date);
      groups.set(other.classId + other.start + other.end + other.title, g);
    });
  });
  return [...groups.values()];
}

/* ---------- demo data (preview only: never written to the user's data) ---------- */
export function demoClasses(monday) {
  const mk = (id, childId, weekday, title, subject, start, end) => ({
    id: `demo-${id}`, demo: true, childId, title, subject, weekday, allDay: !start, start: start || '', end: end || '',
    location: '', teacher: '', repeat: true, startDate: monday, endDate: '', reminder: '', notes: '', exceptions: {},
  });
  return [
    mk('mon-school', 'child1', 1, 'School', 'School'),
    mk('mon-en', 'child1', 1, 'English with Ms. Le', 'English', '16:30', '18:30'),
    mk('tue-school', 'child2', 2, 'School', 'School'),
    mk('tue-en', 'child2', 2, 'English with Ms. Imee', 'English', '18:30', '19:00'),
    mk('tue-math', 'child2', 2, 'Math with Mr. Huy', 'Math', '20:00', '21:30'),
    mk('wed-school', 'child1', 3, 'School', 'School'),
    mk('wed-en', 'child1', 3, 'English with Ms. Le', 'English', '16:30', '18:30'),
  ];
}
