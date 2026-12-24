// "Is this episode / movie already on the server?" - pure functions without I/O, shared by
// server and client. Compares what a file IS (season + episode, provider ID, title), not its
// path: libraries contain names like "SE01E06.mp4", "Episode 2 Staffel 1 von ...mp4" or
// movies lying loose in the library root.

export interface VideoFile {
  path: string;   // relative to the library root
  size: number;
}

export interface TitleInfo {
  folderName: string;
  tmdbId?: string;
  imdbId?: string;
  title?: string;
  year?: string;
}

export function isVideoFile(name: string): boolean {
  return /\.(mkv|mp4|m4v|avi|mov|webm|ts|m2ts|wmv|mpe?g|flv|iso)$/i.test(name)
    && !/(^|[\s._-])(sample|trailer)\.[^.]+$/i.test(name);
}

// Season and episode(s) of a file name; null if it carries no recognisable number.
export function parseEpisodes(name: string): { season: number; episodes: number[] } | null {
  const m = name.match(/(?:^|[^a-z0-9])SE?(\d{1,3})[\s._-]*E(\d{1,4})((?:[\s._-]*E\d{1,4})*)/i);
  if (m) {
    const first = Number(m[2]);
    const rest = [...m[3].matchAll(/(-?)[\s._]*E(\d{1,4})/gi)];
    const episodes = [first];
    for (const r of rest) {
      const last = episodes[episodes.length - 1], next = Number(r[2]);
      if (r[1] && next > last && next - last < 50) for (let e = last + 1; e < next; e++) episodes.push(e);
      episodes.push(next);
    }
    return { season: Number(m[1]), episodes };
  }
  const x = name.match(/(?:^|[^a-z0-9])(\d{1,2})x(\d{2,3})(?!\d)/i);
  if (x) return { season: Number(x[1]), episodes: [Number(x[2])] };
  const season = name.match(/(?:staffel|season)[\s._-]*(\d{1,3})/i);
  const episode = name.match(/(?:episode|folge)[\s._-]*(\d{1,4})/i);
  return season && episode ? { season: Number(season[1]), episodes: [Number(episode[1])] } : null;
}

export function parseTitle(folderName: string): TitleInfo {
  return {
    folderName,
    tmdbId: folderName.match(/\[tmdbid-(.*?)\]/i)?.[1],
    imdbId: folderName.match(/\[imdbid-(.*?)\]/i)?.[1],
    year: folderName.match(/\((\d{4})\)/)?.[1],
    title: folderName.replace(/\[(?:tmdb|imdb)id-.*?\]/gi, '').replace(/\(\d{4}\)/g, '').trim(),
  };
}

const normalize = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// 'same': equal ID, or equal title where the IDs cannot be compared. 'similar': equal title but
// a different ID - either another title of that name (One Piece anime / live action) or a wrong
// ID from the TMDB lookup, so only the user can tell. No fuzzy matching here: "Panem 1" and
// "Panem 2" are 95 % alike.
export function compareTitles(a: TitleInfo, b: TitleInfo): 'same' | 'similar' | null {
  if (a.folderName === b.folderName) return 'same';
  if ((a.tmdbId && a.tmdbId === b.tmdbId) || (a.imdbId && a.imdbId === b.imdbId)) return 'same';
  if (a.year && b.year && a.year !== b.year) return null;
  const ta = normalize(a.title || a.folderName);
  if (!ta || ta !== normalize(b.title || b.folderName)) return null;
  return (a.tmdbId && b.tmdbId) || (a.imdbId && b.imdbId) ? 'similar' : 'same';
}

// The title a target path belongs to: its folder, or the file name for a loose file.
export function titleOfPath(targetPath: string): TitleInfo {
  const parts = targetPath.split('/');
  return parseTitle(parts.length > 1 ? parts[0] : parts[0].replace(/\.[^.]+$/, ''));
}

export type ExistingState =
  | { state: 'missing' | 'unknown' }
  | { state: 'exists' | 'partial' | 'maybe'; files: VideoFile[] };

// `videos`: everything in the library folders of this title, for movies also the library root.
export function findExisting(targetPath: string, kind: 'episode' | 'movie', videos: VideoFile[]): ExistingState {
  const title = titleOfPath(targetPath);
  const of = (level: 'same' | 'similar') => videos.filter(f => compareTitles(title, titleOfPath(f.path)) === level);
  const hit = search(targetPath, kind, of('same'));
  if (hit.state !== 'missing') return hit;
  const similar = search(targetPath, kind, of('similar'));
  return 'files' in similar ? { state: 'maybe', files: similar.files } : hit;
}

function search(targetPath: string, kind: 'episode' | 'movie', inFolders: VideoFile[]): ExistingState {
  if (kind === 'movie') return inFolders.length ? { state: 'exists', files: inFolders } : { state: 'missing' };
  const wanted = parseEpisodes(targetPath.split('/').pop()!);
  if (!wanted) return { state: 'unknown' };
  const covered = new Set<number>();
  const files = inFolders.filter(f => {
    const have = parseEpisodes(f.path.split('/').pop()!);
    const hits = have && have.season === wanted.season ? have.episodes.filter(e => wanted.episodes.includes(e)) : [];
    hits.forEach(e => covered.add(e));
    return hits.length > 0;
  });
  if (!files.length) return { state: 'missing' };
  return { state: wanted.episodes.every(e => covered.has(e)) ? 'exists' : 'partial', files };
}
