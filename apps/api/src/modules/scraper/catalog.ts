// Kept platform-independent so the API, web client and extension agree on categories.
export const categories = {
  article: 'Article', video: 'Video', book: 'Book', paper: 'Paper',
  code: 'Code', thread: 'Thread', music: 'Music',
  movie: 'Movie',
  series: 'TV series',
  episode: 'TV episode',
  streaming: 'Streaming',
  podcast: 'Podcast',
  game: 'Game',
  course: 'Course',
  product: 'Product',
  recipe: 'Recipe',
  place: 'Place',
  event: 'Event',
  document: 'Document',
  image: 'Image',
  app: 'App',
} as const;

export type Category = keyof typeof categories;
export const watchLabels = { later: 'Watchlist', watching: 'Watching', watched: 'Watched' } as const;
export type WatchStatus = keyof typeof watchLabels;
export const isWatchable = (kind: string) =>
  ['movie', 'series', 'episode', 'streaming', 'video'].includes(kind.toLowerCase());

const schemaTypes: Record<string, Category> = {
  movie: 'movie', tvseries: 'series', tvseason: 'series', tvepisode: 'episode',
  'video.movie': 'movie', 'video.tv_show': 'series', 'video.episode': 'episode',
  podcastseries: 'podcast', podcastseason: 'podcast', podcastepisode: 'podcast',
  videogame: 'game', game: 'game', course: 'course', courseinstance: 'course',
  product: 'product', productgroup: 'product', 'product.item': 'product', recipe: 'recipe',
  place: 'place', localbusiness: 'place', restaurant: 'place', hotel: 'place', touristattraction: 'place',
  event: 'event', musicevent: 'event', sportsevent: 'event', educationevent: 'event',
  softwareapplication: 'app', mobileapplication: 'app', webapplication: 'app',
  digitaldocument: 'document', photograph: 'image',
};

export function schemaCategory(value: string): Category | undefined {
  const key = value.replace(/^https?:\/\/schema\.org\//i, '').toLowerCase();
  return Object.prototype.hasOwnProperty.call(schemaTypes, key) ? schemaTypes[key] : undefined;
}

const providers: Record<string, string> = {
  'netflix.com': 'Netflix', 'primevideo.com': 'Prime Video', 'disneyplus.com': 'Disney+',
  'hulu.com': 'Hulu', 'max.com': 'Max', 'hbomax.com': 'HBO Max', 'tv.apple.com': 'Apple TV',
  'peacocktv.com': 'Peacock', 'paramountplus.com': 'Paramount+', 'crunchyroll.com': 'Crunchyroll',
  'hotstar.com': 'Hotstar', 'tubitv.com': 'Tubi', 'mubi.com': 'MUBI', 'imdb.com': 'IMDb',
  'themoviedb.org': 'TMDB', 'letterboxd.com': 'Letterboxd', 'trakt.tv': 'Trakt',
};

export function streamingProvider(url: URL) {
  const host = url.hostname.toLowerCase();
  const domain = Object.keys(providers).find(d => host === d || host.endsWith('.' + d));
  if (domain) return providers[domain];
  if (/(^|\.)amazon\.[a-z.]+$/.test(host) && /\/gp\/video\/|\/video\/detail\//i.test(url.pathname)) return 'Prime Video';
  return undefined;
}

export function netflixId(url: URL) {
  if (!/(^|\.)netflix\.com$/.test(url.hostname)) return undefined;
  return url.pathname.match(/\/(?:title|watch)\/(\d+)(?:\/|$)/)?.[1] ??
    url.searchParams.get('jbv')?.match(/^\d+$/)?.[0];
}

export function catalogCategory(url: URL): Category | undefined {
  const path = url.pathname.toLowerCase();
  const host = url.hostname.toLowerCase();
  const is = (...domains: string[]) => domains.some(d => host === d || host.endsWith('.' + d));
  const provider = streamingProvider(url);
  if (provider) {
    if (/\/(episodes?|tv-episode)\//.test(path) || (provider === 'Crunchyroll' && path.includes('/watch/'))) return 'episode';
    if (/\/(series|tv|tv-shows?|shows?|seasons?|tv-series)\//.test(path)) return 'series';
    if (/\/(movies?|films?)\//.test(path)) return 'movie';
    return 'streaming';
  }
  if (is('podcasts.apple.com','podcasts.google.com','pocketcasts.com','podbean.com','podchaser.com') ||
      (is('spotify.com') && /\/(show|episode)\//.test(path))) return 'podcast';
  if (is('store.steampowered.com','store.epicgames.com','gog.com','itch.io','igdb.com','store.playstation.com')) return 'game';
  if (is('coursera.org','edx.org','udemy.com','khanacademy.org','skillshare.com','ocw.mit.edu')) return 'course';
  if (is('apps.apple.com','play.google.com','chromewebstore.google.com','apps.microsoft.com')) return 'app';
  if (is('eventbrite.com','ticketmaster.com','meetup.com')) return 'event';
  if (is('maps.app.goo.gl','maps.apple.com','maps.google.com','openstreetmap.org') ||
      (/(^|\.)google\.[a-z.]+$/.test(host) && path.startsWith('/maps'))) return 'place';
  if (is('allrecipes.com','bbcgoodfood.com','seriouseats.com','foodnetwork.com') || /\/recipes?\//.test(path)) return 'recipe';
  if (is('etsy.com','ebay.com','aliexpress.com') || /\/(products?|dp|gp\/product)\//.test(path)) return 'product';
  if (is('docs.google.com','drive.google.com','dropbox.com') || /\.(pdf|docx?|xlsx?|pptx?|odt|csv|txt)$/.test(path)) return 'document';
  if (is('unsplash.com','pexels.com','flickr.com') || /\.(jpe?g|webp|avif|gif|png)$/.test(path)) return 'image';
  if (/\.(mp4|webm|m4v|mov)$/.test(path)) return 'video';
  if (/\.(mp3|flac|wav|m4a)$/.test(path)) return 'music';
  if (/\.(epub|mobi)$/.test(path)) return 'book';
  return undefined;
}
