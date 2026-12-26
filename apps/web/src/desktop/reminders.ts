import type { WorkspaceResource } from '../data/workspace';
import type { WorkspaceNote } from '../lib/notes';

export type ReminderKind = 'note' | 'later' | 'music';
export type Reminder = { kind: ReminderKind; title: string; body: string; target: string };
export type Visits = Record<string, number>;
const day = 86400000;

export const isLater = (label: string) =>
  /^(?:(?:read|watch|for|save[ -]for)[ _-]?)?later$/i.test(label.trim());

export function reminderCandidates(
  resources: WorkspaceResource[],
  notes: WorkspaceNote[],
  visits: Visits,
  now: number,
  laterIds = new Set<string>(),
) {
  const candidates: Reminder[] = [];
  const byId = new Map(resources.map((r) => [r.id, r]));
  const artist = (r: WorkspaceResource) => r.author?.trim().toLowerCase();
  const favorites = new Set(
    resources.filter((r) => r.kind === 'music' && r.isFavorite && artist(r)).map(artist),
  );
  const later = (r: WorkspaceResource) =>
    r.watchStatus === 'later' || laterIds.has(r.id) || r.tags.some(isLater);
  const blocked = (r: WorkspaceResource) =>
    r.watchStatus === 'watched' || r.watchStatus === 'watching' || (later(r) && !!visits[r.id]);

  for (const r of resources) {
    if (blocked(r)) continue;
    const age = now - Math.max(Date.parse(r.createdAt), visits[r.id] || 0);
    if (later(r) && age >= 3 * day) {
      candidates.push({ kind: 'later', title: 'Still on your list', body: r.title, target: r.id });
    } else if (r.kind === 'music' && age >= 7 * day && (r.isFavorite || favorites.has(artist(r)))) {
      const title = r.isFavorite ? 'Rediscover a favorite' : 'More from a favorite artist';
      candidates.push({
        kind: 'music',
        title,
        body: [r.title, r.author].filter(Boolean).join(' · '),
        target: r.id,
      });
    }
  }
  for (const note of notes) {
    const linked = note.resourceId ? byId.get(note.resourceId) : undefined;
    if (linked && (blocked(linked) || later(linked) || linked.kind === 'music')) continue;
    const target = 'note:' + note.id;
    const last = Math.max(
      Date.parse(note.updatedAt),
      visits[target] || 0,
      linked ? visits[linked.id] || 0 : 0,
    );
    if (now - last >= 7 * day && note.contentMarkdown.trim()) {
      candidates.push({
        kind: 'note',
        title: 'Look back at your notes',
        body: note.title || note.contentMarkdown.slice(0, 80),
        target,
      });
    }
  }
  return candidates;
}

// One suggestion per category per day. Dismissal never causes an immediate replacement.
export function dailyReminders(candidates: Reminder[], history: Visits, now: number) {
  const result: Reminder[] = [];
  for (const kind of ['note', 'later', 'music'] as const) {
    if (now - (history[kind] ?? 0) < day) continue;
    const next = candidates
      .filter((r) => r.kind === kind && now - (history[r.target] ?? 0) >= 14 * day)
      .sort((a, b) => (history[a.target] ?? 0) - (history[b.target] ?? 0))[0];
    if (next) result.push(next);
  }
  return result;
}
