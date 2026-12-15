import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addClass, blankDraft, cancelOccurrence, childLabel, deleteClass, demoClasses, draftConflicts, draftFromClass, draftFromOccurrence,
  emptySchedule, ensureSchedule, findOverlaps, mondayOf, occurrencesInRange, updateOccurrence, updateSeries, validateDraft, weekLabel, weekdayOf,
} from '../src/modules/learning/schedule.js';

const MON = '2025-12-15'; // Monday
const week = (s, mon = MON) => occurrencesInRange(s.classes, mon, mondayOf(mon) === mon ? addDays(mon, 6) : mon);
const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); const x = new Date(y, m - 1, d + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const draft = (o) => ({ ...blankDraft({ date: MON }), ...o });
const mk = (s, o, id) => addClass(s, draft(o), { id, now: 't' });

test('dates: weekday, monday, label', () => {
  assert.equal(weekdayOf(MON), 1);
  assert.equal(weekdayOf('2025-12-21'), 7);
  assert.equal(mondayOf('2025-12-21'), MON);
  assert.equal(weekLabel(MON), 'Dec 15–21');
  assert.equal(weekLabel('2025-12-29'), 'Dec 29 – Jan 4');
});

test('migration adds an empty schedule and never overwrites an existing one', () => {
  const old = { courses: [], weekly: [] };
  const a = ensureSchedule(old);
  assert.deepEqual(a.schedule, emptySchedule());
  assert.equal(a.courses, old.courses);
  const withData = { schedule: { classes: [{ id: 'x', title: 'Piano', repeat: false, startDate: MON }], children: [{ id: 'child1', name: 'An' }] } };
  const b = ensureSchedule(withData);
  assert.equal(b.schedule.classes.length, 1);
  assert.equal(b.schedule.classes[0].title, 'Piano');
  assert.deepEqual(b.schedule.children.map((c) => c.name), ['An', '']);
  assert.equal(ensureSchedule(b), b); // idempotent
});

test('child names fall back to Child 1 / Child 2', () => {
  const kids = [{ id: 'child1', name: '' }, { id: 'child2', name: ' Bông ' }];
  assert.equal(childLabel(kids, 'child1'), 'Child 1');
  assert.equal(childLabel(kids, 'child2'), 'Bông');
});

test('validation: required fields and end after start', () => {
  assert.deepEqual(Object.keys(validateDraft(draft({}))).sort(), ['end', 'start', 'title']);
  assert.equal(validateDraft(draft({ title: 'Math', start: '20:00', end: '20:00' })).end, 'End time must be after start time.');
  assert.deepEqual(validateDraft(draft({ title: 'Math', start: '20:00', end: '21:30' })), {});
  assert.deepEqual(validateDraft(draft({ title: 'School', allDay: true })), {});
  assert.ok(validateDraft(draft({ title: 'M', start: '1:00', end: '2:00', endDate: '2025-12-01' })).endDate);
});

test('weekly series respects start/end date', () => {
  let s = mk(emptySchedule(), { title: 'Math', weekday: 2, start: '20:00', end: '21:30', startDate: '2025-12-10', endDate: '2025-12-23' }, 'm');
  assert.deepEqual(occurrencesInRange(s.classes, '2025-12-01', '2026-01-31').map((o) => o.date), ['2025-12-16', '2025-12-23']);
  s = mk(emptySchedule(), { title: 'Trip', repeat: false, weekday: 3, start: '08:00', end: '09:00', startDate: MON }, 't');
  assert.equal(s.classes[0].startDate, '2025-12-17'); // one-off class sits on its weekday in that week
});

test('editing or cancelling one occurrence leaves the rest of the series alone', () => {
  let s = mk(emptySchedule(), { title: 'English', weekday: 1, start: '16:30', end: '18:30', startDate: '2025-12-01' }, 'e');
  const occ = occurrencesInRange(s.classes, MON, MON)[0];
  s = updateOccurrence(s, 'e', MON, { ...draftFromOccurrence(s.classes[0], occ), start: '17:00', end: '19:00', weekday: 3 });
  const got = occurrencesInRange(s.classes, '2025-12-08', '2025-12-28').map((o) => `${o.date} ${o.start}`);
  assert.deepEqual(got, ['2025-12-08 16:30', '2025-12-17 17:00', '2025-12-22 16:30']);
  s = cancelOccurrence(s, 'e', '2025-12-22');
  assert.deepEqual(occurrencesInRange(s.classes, '2025-12-08', '2025-12-29').map((o) => o.date), ['2025-12-08', '2025-12-17', '2025-12-29']);
  // A moved occurrence is still found from the week it moved into.
  assert.equal(occurrencesInRange(s.classes, '2025-12-17', '2025-12-17')[0].origDate, MON);
});

test('editing the series keeps exceptions that still match, drops those that do not', () => {
  let s = mk(emptySchedule(), { title: 'English', weekday: 1, start: '16:30', end: '18:30', startDate: '2025-12-01' }, 'e');
  s = updateOccurrence(s, 'e', MON, { ...draftFromClass(s.classes[0]), location: 'Room 2' });
  s = cancelOccurrence(s, 'e', '2025-12-22');
  // Same weekday, new title: both exceptions kept, the override only holds the location.
  let r = updateSeries(s, 'e', { ...draftFromClass(s.classes[0]), title: 'English (B1)' });
  assert.equal(r.dropped, 0);
  const wk = occurrencesInRange(r.schedule.classes, MON, MON)[0];
  assert.equal(wk.title, 'English (B1)');
  assert.equal(wk.location, 'Room 2');
  // Series starts later: the Dec 15 exception is outside the range now and is removed.
  r = updateSeries(r.schedule, 'e', { ...draftFromClass(r.schedule.classes[0]), startDate: '2025-12-20' });
  assert.equal(r.dropped, 1);
  assert.deepEqual(Object.keys(r.schedule.classes[0].exceptions), ['2025-12-22']);
});

test('overlaps are found across both children, touching classes are fine, all-day ignored', () => {
  let s = emptySchedule();
  s = mk(s, { childId: 'child1', title: 'English with Ms. Imee', weekday: 2, start: '20:00', end: '20:30' }, 'a');
  s = mk(s, { childId: 'child2', title: 'Math with Mr. Huy', weekday: 2, start: '20:00', end: '21:30' }, 'b');
  s = mk(s, { childId: 'child2', title: 'Piano', weekday: 2, start: '21:30', end: '22:00' }, 'c');
  s = mk(s, { childId: 'child1', title: 'School', weekday: 2, allDay: true }, 'd');
  const occ = occurrencesInRange(s.classes, MON, '2025-12-21');
  const ov = findOverlaps(occ);
  assert.deepEqual([...ov.keys()].sort(), ['a@2025-12-16', 'b@2025-12-16']);
  assert.equal(ov.get('a@2025-12-16')[0].title, 'Math with Mr. Huy');
});

test('draft conflicts name the clashing class; occurrence edits only check that date', () => {
  let s = mk(emptySchedule(), { childId: 'child2', title: 'Math', weekday: 2, start: '20:00', end: '21:30', startDate: MON }, 'm');
  const c = draftConflicts(s, draft({ childId: 'child1', title: 'English', weekday: 2, start: '20:15', end: '20:45', startDate: MON, endDate: '2025-12-30' }), { mode: 'add' });
  assert.equal(c.length, 1);
  assert.equal(c[0].other.title, 'Math');
  assert.deepEqual(c[0].dates, ['2025-12-16', '2025-12-23', '2025-12-30']);
  s = mk(s, { title: 'English', weekday: 3, start: '20:00', end: '21:00', startDate: MON }, 'e');
  const occ = occurrencesInRange(s.classes, '2025-12-17', '2025-12-17')[0];
  const moved = { ...draftFromOccurrence(s.classes[1], occ), weekday: 2 };
  const oc = draftConflicts(s, moved, { mode: 'occurrence', classId: 'e', origDate: '2025-12-17' });
  assert.deepEqual(oc.map((x) => [x.other.title, x.dates]), [['Math', ['2025-12-16']]]);
});

test('delete class removes it; demo data is separate and marked', () => {
  let s = mk(emptySchedule(), { title: 'X', weekday: 1, start: '08:00', end: '09:00' }, 'x');
  s = deleteClass(s, 'x');
  assert.equal(s.classes.length, 0);
  const demo = demoClasses(MON);
  assert.ok(demo.every((c) => c.demo && c.id.startsWith('demo-')));
  const tue = occurrencesInRange(demo, '2025-12-16', '2025-12-16').map((o) => `${o.allDay ? 'all day' : o.start} ${o.title}`);
  assert.deepEqual(tue, ['all day School', '18:30 English with Ms. Imee', '20:00 Math with Mr. Huy']);
  assert.equal(week(emptySchedule()).length, 0);
});
