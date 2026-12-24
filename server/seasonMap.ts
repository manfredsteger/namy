// Staffel-Umrechnung zwischen zwei Zählungen derselben Serie. Die Quelle
// (AniWorld) teilt lange Serien in kürzere Staffeln auf als TMDB, wonach sich
// die Bibliothek richtet — eine Folge „S05 E06" der Quelle kann dort „S02E06"
// heißen. Umgerechnet wird über die durchlaufende Folgennummer, aber nur, wenn
// die Staffelgrenzen nachweislich zusammenpassen. Im Zweifel: nicht umrechnen.
//
// Reine Funktionen ohne I/O. Dieselbe Datei liegt in namy (server/seasonMap.ts).

export interface TargetSeason {
  season: number;
  count: number;
  airDates?: (string | null)[];  // Ausstrahlung je Folge (JJJJ-MM-TT), Index 0 = E01
}

// Quell-Folgen from..to einer Staffel -> Ziel-Staffel `season`, Folge = e + offset.
export interface SeasonSegment { from: number; to: number; season: number; offset: number; }

// Quell-Staffel -> Segmente. Nur Staffeln, deren Nummern sich ändern UND deren
// Lage gesichert ist; fehlt eine Staffel hier, bleibt ihre Nummer wie sie ist.
export type SeasonMap = Record<number, SeasonSegment[]>;

// Ab dieser Sendepause gilt eine Stelle mitten in einer Ziel-Staffel als echte
// Staffelgrenze der Quelle.
const MIN_GAP_DAYS = 21;

function cumulative(counts: number[]): number[] {
  const out = [0];
  for (const c of counts) out.push(out[out.length - 1] + c);
  return out;
}

function hasGap(dates: (string | null)[] | undefined, after: number): boolean {
  const a = Date.parse(dates?.[after - 1] || ''), b = Date.parse(dates?.[after] || '');
  return Number.isFinite(a) && Number.isFinite(b) && (b - a) / 86400000 >= MIN_GAP_DAYS;
}

// Die reguläre Zählung (Staffel 1..n, lückenlos); Specials (Staffel 0) zählen nicht mit.
function regular(target: TargetSeason[]): TargetSeason[] {
  return target.filter(t => t.season > 0 && t.count > 0).sort((a, b) => a.season - b.season);
}

export function buildSeasonMap(source: number[], targetSeasons: TargetSeason[]): SeasonMap {
  const target = regular(targetSeasons);
  const map: SeasonMap = {};
  if (!source.length || !target.length || target.some((t, i) => t.season !== i + 1)) return map;
  const src = cumulative(source), dst = cumulative(target.map(t => t.count));
  const total = dst[dst.length - 1];

  // Beginnt die Quell-Staffel nach `o` Folgen an einer gesicherten Stelle?
  const verified = (o: number): boolean => {
    if (o >= total) return false;
    const common = Math.max(...src.filter(v => v <= o && dst.includes(v)));
    if (common === o) return true;
    if (dst.some(v => v > common && v < o)) return false;        // Grenzen laufen auseinander
    const k = dst.indexOf(common);
    if (src.includes(dst[k + 1])) return true;                   // Ziel-Staffel endet auch in der Quelle
    return src.filter(v => v > common && v <= o).every(v => hasGap(target[k].airDates, v - common));
  };

  source.forEach((count, i) => {
    const o = src[i];
    if (count <= 0 || !verified(o)) return;
    if (dst[i] === o && target[i] && count <= target[i].count) return; // gleiche Nummern
    // Reicht die Quell-Staffel über eine Ziel-Grenze hinaus, muss auch ihr Ende
    // passen (die letzte, noch laufende darf kürzer sein) — sonst ist es eher
    // eine andere Serie gleichen Namens.
    const end = o + count, crosses = dst.some(v => v > o && v < end);
    if (crosses && !dst.includes(end) && (i < source.length - 1 || end > total)) return;
    const segments: SeasonSegment[] = [];
    target.forEach((t, k) => {
      const from = Math.max(o, dst[k]) - o + 1, to = Math.min(o + count, dst[k + 1]) - o;
      if (from <= to) segments.push({ from, to, season: t.season, offset: o - dst[k] });
    });
    if (segments.length) map[i + 1] = segments;
  });
  return map;
}

export function convertEpisode(segments: SeasonSegment[] | undefined, episode: number): { season: number; episode: number } | null {
  const s = segments?.find(x => episode >= x.from && episode <= x.to);
  return s ? { season: s.season, episode: episode + s.offset } : null;
}

// Nach welcher Zählung liegt die Serie schon in der Bibliothek? `have` = höchste
// vorhandene Folge je Staffel. „source" nur, wenn der Bestand in der Ziel-Zählung
// gar nicht vorkommen kann (z.B. Staffel 2, obwohl TMDB nur eine kennt) — dann
// soll Neues zum Bestand passen statt die Serie zu mischen.
export function libraryNumbering(have: Map<number, number>, targetSeasons: TargetSeason[]): 'source' | 'target' {
  const counts = new Map(regular(targetSeasons).map(t => [t.season, t.count]));
  for (const [season, highest] of have) {
    if (season > 0 && highest > (counts.get(season) ?? 0)) return 'source';
  }
  return 'target';
}
