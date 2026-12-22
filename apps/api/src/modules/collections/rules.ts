// Pure matcher shared by the API and Finder's optimistic updates.
export type Rules = {
  watchStatus?: string;
  folderId?: string;
  tagId?: string;
  kind?: string;
  domain?: string;
  liked?: boolean;
  annotated?: boolean;
};

export function matchesRules(
  rule: Rules,
  item: {
    watchStatus?: string | null;
    folderId: string | null;
    kind: string;
    url: string;
    isFavorite: boolean;
    annotated: boolean;
    tagIds: string[];
  },
) {
  if (rule.watchStatus && item.watchStatus !== rule.watchStatus) return false;
  if (rule.folderId && item.folderId !== rule.folderId) return false;
  if (rule.kind && item.kind !== rule.kind) return false;
  if (rule.liked && !item.isFavorite) return false;
  if (rule.annotated && !item.annotated) return false;
  if (rule.tagId && !item.tagIds.includes(rule.tagId)) return false;
  if (rule.domain) {
    const host = new URL(item.url).hostname;
    const domain = rule.domain.toLowerCase();
    if (host !== domain && !host.endsWith('.' + domain)) return false;
  }
  return true;
}
