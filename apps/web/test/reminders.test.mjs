import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyReminders, reminderCandidates } from '../src/desktop/reminders.ts';

const now = Date.parse('2026-12-25');
const old = '2026-12-01';
const save = (id, fields) => ({ id, title: id, kind: 'series', tags: [], createdAt: old, ...fields });
const note = (resourceId = null) => ({
  id: 'n',
  title: 'Draft',
  contentMarkdown: 'Review this',
  updatedAt: old,
  resourceId,
});

test('skip visited, watched and in-progress items including linked notes', () => {
  const library = [
    save('a', { watchStatus: 'later' }),
    save('b', { watchStatus: 'watched' }),
    save('c', { watchStatus: 'watching' }),
    save('d', { tags: ['for-later'] }),
  ];
  assert.deepEqual(
    reminderCandidates(
      library,
      library.map((r) => note(r.id)),
      { a: now, d: now },
      now,
    ),
    [],
  );
});
test('a later folder or collection is eligible only until opened', () => {
  const ids = new Set(['r']);
  assert.equal(reminderCandidates([save('r')], [], {}, now, ids)[0].kind, 'later');
  assert.deepEqual(reminderCandidates([save('r')], [], { r: now }, now, ids), []);
});
test('rotate favorites, artist matches and old notes without repeating dismissed reminders', () => {
  const library = [
    save('m', { kind: 'music', author: 'Artist', isFavorite: true }),
    save('m2', { kind: 'music', author: 'artist' }),
    save('other', { kind: 'music' }),
    save('s', { watchStatus: 'later' }),
  ];
  const items = reminderCandidates(library, [note()], {}, now);
  assert.deepEqual(
    dailyReminders(items, {}, now).map((x) => x.target),
    ['note:n', 's', 'm'],
  );
  assert.deepEqual(dailyReminders(items, { note: now, later: now, music: now }, now), []);
  assert.deepEqual(
    reminderCandidates(library, [note()], { 'note:n': now, m: now, s: now }, now).map((x) => x.target),
    ['m2'],
  );
});
test('no reminders for new content', () => {
  const today = new Date(now).toISOString();
  assert.deepEqual(
    reminderCandidates(
      [save('s', { watchStatus: 'later', createdAt: today })],
      [{ ...note(), updatedAt: today }],
      {},
      now,
    ),
    [],
  );
});
