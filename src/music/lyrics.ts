/** Lightweight English syllable and rhyme heuristics for the lyric-writing tool. */

const EXCEPTIONS: Record<string, number> = {
  every: 2, fire: 1, hour: 1, our: 1, being: 2, idea: 3, real: 1, heaven: 2, evening: 2, different: 2, beautiful: 3, family: 3, camera: 3,
  poem: 2, poetry: 3, lion: 2, science: 2, quiet: 2, diamond: 2, cruel: 1, dream: 1, people: 2, eyes: 1, ocean: 2, radio: 3, video: 3,
};

export function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (EXCEPTIONS[w] !== undefined) return EXCEPTIONS[w];
  let groups = (w.match(/[aeiouy]+/g) ?? []).length;
  if (w.length > 2 && /[^aeiouy]e$/.test(w) && !/[^aeiouy]le$/.test(w)) groups--; // silent e
  if (/[^aeiouyt d]ed$/.test(w) || /[aeiouy][^aeiouy]ed$/.test(w)) groups--; // walked, loved
  if (/es$/.test(w) && !/(s|x|z|ch|sh|c|g)es$/.test(w) && groups > 1) groups--;
  return Math.max(1, groups);
}

export const wordsOf = (line: string) => line.toLowerCase().match(/[a-z']+/g)?.map((x) => x.replace(/'/g, '')) ?? [];
export const countLineSyllables = (line: string) => wordsOf(line).reduce((a, w) => a + countSyllables(w), 0);
export const lastWord = (line: string) => wordsOf(line).slice(-1)[0] ?? '';

export function rhymeKey(word: string): string {
  let w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (w.length > 3 && /[^aeiouy]e$/.test(w)) w = w.slice(0, -1);
  const m = /[aeiouy]+[^aeiouy]*$/.exec(w);
  return m ? m[0] : w;
}

export function rhymes(a: string, b: string): boolean {
  const x = a.toLowerCase().replace(/[^a-z]/g, '');
  const y = b.toLowerCase().replace(/[^a-z]/g, '');
  if (!x || !y || x === y) return false;
  const ka = rhymeKey(x);
  const kb = rhymeKey(y);
  if (ka === kb && ka.length >= 2) return true;
  return x.length > 3 && y.length > 3 && x.slice(-3) === y.slice(-3);
}

/** Letters like 'AABB' → fraction of required rhyming/non-rhyming relations satisfied (0..1). */
export function schemeScore(lines: string[], scheme: string): number {
  const ends = lines.map(lastWord);
  let ok = 0;
  let total = 0;
  for (let i = 0; i < scheme.length; i++) {
    for (let j = i + 1; j < scheme.length; j++) {
      if (scheme[i] === scheme[j]) {
        total++;
        if (ends[i] && ends[j] && rhymes(ends[i], ends[j])) ok++;
      }
    }
  }
  return total ? ok / total : 1;
}
