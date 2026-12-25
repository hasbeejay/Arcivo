import type { ResourceKind, WorkspaceTag } from '../data/workspace';

interface TagSuggestionInput {
  url: URL | null;
  title: string;
  description?: string;
  siteName?: string | null;
  kind: ResourceKind | null;
  library: WorkspaceTag[];
  selected: string[];
  fragment: string;
}

const topics = [
  ['javascript', 'js', 'ecmascript'],
  ['typescript', 'tsconfig'],
  ['react', 'reactjs', 'react js'],
  ['next.js', 'nextjs', 'app router'],
  ['css', 'cascading style sheets', 'tailwind', 'tailwindcss'],
  ['css grid', 'grid layout', 'grid layouts'],
  ['web development', 'frontend', 'front end', 'backend', 'back end', 'full stack', 'webdev'],
  ['api', 'apis', 'rest api', 'graphql', 'webhooks'],
  ['accessibility', 'a11y', 'wcag', 'screen reader'],
  ['ui design', 'user interface', 'design system', 'design systems', 'figma'],
  ['python', 'django', 'fastapi', 'pandas'],
  ['postgresql', 'postgres', 'psql'],
  ['databases', 'database', 'sql', 'mysql', 'sqlite', 'mongodb'],
  ['machine learning', 'deep learning', 'neural network', 'neural networks'],
  ['ai', 'artificial intelligence', 'llm', 'llms', 'language model', 'language models'],
  ['data science', 'data analysis', 'data visualization'],
  ['software testing', 'unit tests', 'integration tests', 'end to end testing'],
  ['research', 'research paper', 'systematic review', 'doi', 'arxiv'],
  ['photography', 'camera settings', 'photo editing'],
  ['productivity', 'time management', 'task management', 'note taking'],
  ['finance', 'personal finance', 'investing', 'budgeting'],
  ['cooking', 'recipe', 'recipes', 'meal prep', 'baking'],
  ['travel', 'itinerary', 'travel guide'],
];

const providers = [
  ['github', 'github.com'],
  ['youtube', 'youtube.com', 'youtu.be'],
  ['spotify', 'spotify.com'],
  ['instagram', 'instagram.com'],
  ['tiktok', 'tiktok.com'],
  ['soundcloud', 'soundcloud.com'],
  ['vimeo', 'vimeo.com'],
];

const filler = new Set(
  'about all and are articles best blog build building can complete content docs download easy example first for free from get getting guide have home how index into introduction its learn learning make making more new news official online overview page part practical quick read resource resources save step started starting the their them there these this tips tool tools tutorial ultimate understand understanding use using video watch what when where which will with work works your'.split(' '),
);

function normalize(value: string): string {
  return value.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim();
}

function readablePath(url: URL | null): string {
  if (!url) return '';
  try {
    return decodeURIComponent(url.pathname);
  } catch {
    return url.pathname;
  }
}

function isMeaningfulWord(word: string): boolean {
  return word.length >= 3 && /^[\p{L}][\p{L}\p{N}+#]*$/u.test(word) && !filler.has(word);
}

export function suggestTags({ url, title, description, siteName, kind, library, selected, fragment }: TagSuggestionInput): string[] {
  const path = readablePath(url);
  const fields = [title, path, description ?? '', siteName ?? ''].map(normalize);
  const weights = [6, 4, 2, 1];
  const relevance = (term: string) => fields.reduce((score, field, index) => (
    field && ` ${field} `.includes(` ${term} `) ? score + weights[index] : score
  ), 0);
  const libraryByName = new Map(library.map(tag => [normalize(tag.name), tag]));
  const candidates = new Map<string, { name: string; score: number }>();
  const used = new Set(selected.map(normalize));
  const search = normalize(fragment);

  const offer = (name: string, score: number) => {
    const key = normalize(name);
    const existing = libraryByName.get(key);
    const label = existing?.name ?? name;
    if (!key || label.length > 30 || (search && !key.includes(search))) return;
    const priority = score + (key.startsWith(search) && search ? 30 : 0) + (existing ? 3 : 0);
    if (priority > (candidates.get(key)?.score ?? -1)) candidates.set(key, { name: label, score: priority });
  };

  for (const tag of library) {
    const key = normalize(tag.name);
    const match = key.length >= 2 ? relevance(key) : 0;
    if (match || search || !url) offer(tag.name, (match ? 20 + match : 0) + Math.min(tag.count, 10) / 10);
  }

  if (url) {
    const topicPhrases = new Set<string>();
    for (const [topic, ...aliases] of topics) {
      const terms = [topic, ...aliases].map(normalize);
      const match = Math.max(...terms.map(relevance));
      if (match >= 2) offer(topic, 12 + match);
      for (const term of terms) topicPhrases.add(term);
    }

    // Keep adjacent title/slug words together so a novel subject can surface as a tag.
    const slug = path.split('/').filter(Boolean).at(-1) ?? '';
    for (const [index, source] of [title, slug].entries()) {
      const words = normalize(source).split(' ');
      for (let position = 0; position < words.length - 1; position += 1) {
        const phrase = `${words[position]} ${words[position + 1]}`;
        if (isMeaningfulWord(words[position]) && isMeaningfulWord(words[position + 1]) && !topicPhrases.has(phrase)) {
          offer(phrase, 9 - index - Math.min(position, 20) / 100);
        }
      }
    }

    for (const [provider, ...domains] of providers) {
      if (domains.some(domain => url.hostname === domain || url.hostname.endsWith(`.${domain}`))) offer(provider, 8);
    }
    if (kind && kind !== 'article') offer(kind, 6);
  }

  const ranked = [...candidates.entries()]
    .sort(([, left], [, right]) => right.score - left.score || left.name.localeCompare(right.name));
  const visible = search ? ranked : ranked.slice(0, 5);
  return visible
    .filter(([key]) => !used.has(key))
    .slice(0, Math.max(0, Math.min(5, 10 - selected.length)))
    .map(([, candidate]) => candidate.name);
}
