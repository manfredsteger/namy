// Episode counts per season as AniWorld lists them. AniWorld splits long series into
// shorter seasons than TMDB, so files named after it need converting (see seasonMap.ts).

const BASE = 'https://aniworld.to';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';

/** Page HTML, or null when the page does not exist. Throws when the site is unreachable. */
async function fetchPage(path: string): Promise<string | null> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'user-agent': UA, 'accept-language': 'de-DE,de;q=0.9' },
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`AniWorld HTTP ${res.status}`);
  return res.text();
}

export function slugify(title: string): string {
  return title.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/['’.:,!?()]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function parseSeasonNumbers(html: string, slug: string): number[] {
  const found = new Set([...html.matchAll(new RegExp(`/anime/${slug}/staffel-(\\d+)"`, 'g'))].map(m => Number(m[1])));
  return [...found].filter(n => n > 0).sort((a, b) => a - b);
}

export function countEpisodes(html: string, slug: string, season: number): number {
  return new Set([...html.matchAll(new RegExp(`/anime/${slug}/staffel-${season}/episode-(\\d+)"`, 'g'))].map(m => m[1])).size;
}

/** Season sizes [S1, S2, ...] of the first title AniWorld knows, or null if none is listed there. */
export async function fetchAniworldSeasons(titles: string[]): Promise<number[] | null> {
  for (const slug of new Set(titles.map(slugify).filter(Boolean))) {
    const html = await fetchPage(`/anime/${slug}`);
    if (!html) continue;
    const numbers = parseSeasonNumbers(html, slug);
    if (!numbers.length || numbers.some((n, i) => n !== i + 1)) continue;
    const counts: number[] = [];
    for (const n of numbers) {
      counts.push(countEpisodes(await fetchPage(`/anime/${slug}/staffel-${n}`) || '', slug, n));
      await new Promise(r => setTimeout(r, 150));
    }
    return counts;
  }
  return null;
}
