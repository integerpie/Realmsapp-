import type { AtlasDataset, CulturalAffinity, Kingdom, RegionMeta } from '../types/atlas';

const fam = (b: string): string =>
  'xyzq'.includes(b) ? 'X' : '12345678'.includes(b) ? 'IA' : b;

export const phylum = (b: string): number => {
  if ('abceohJΣ'.includes(b)) return 0; // Afroasiatic
  if ('sngfu'.includes(b)) return 1; // Nilo-Saharan
  if ('mtkwrdxyzq'.includes(b)) return 2; // Niger-Congo
  if (b === 'K') return 3; // Khoe-San
  if ('123456789'.includes(b)) return 5; // Indo-Iranian
  if ('ABC'.includes(b)) return 6; // Dravidian
  if ('DEFip'.includes(b)) return 7; // Sino-Tibetan
  if (b === 'G') return 8; // Austroasiatic
  if (b === 'T') return 9; // Turkic
  if (b === 'I') return 10; // Caucasian
  if ('RHLSWPNQБ'.includes(b) || b === 'Я') return 11; // European IE
  if (b === 'V') return 12; // Basque
  if (b === 'U' || b === 'Φ') return 13; // Uralic
  if (b === 'j') return 14; // Tai-Kadai
  if (b === 'v') return 15; // Hmong-Mien
  if (b === '0') return 16; // Austronesian
  if (b === 'M') return 17; // Mongolic
  if (b === 'O') return 18; // Tungusic
  if (b === 'Y') return 19; // Koreanic
  if (b === 'Z') return 20; // Japonic
  if (b === 'Ω') return 21; // Papuan
  if (b === 'Ξ') return 22; // Paleo-Siberian / Ainu
  if (b === 'Α') return 23; // North American
  if (b === 'Μ') return 24; // Mesoamerican
  if (b === 'Ψ') return 25; // Andean
  if (b === 'Γ') return 26; // Amazonian
  return 4;
};

export function linguisticSimilarity(
  a: Pick<RegionMeta, 'b' | 'g' | 'v'>,
  b: Pick<RegionMeta, 'b' | 'g' | 'v'>
): number {
  if (a.g && b.g && a.g === b.g && a.v && b.v && a.v === b.v) return 1;
  if (a.g && b.g && a.g === b.g) return 0.85;
  if (a.b && b.b && a.b === b.b) return 0.55;
  if (a.b && b.b && fam(a.b) === fam(b.b)) return 0.35;
  if (a.b && b.b && phylum(a.b) === phylum(b.b)) return 0.16;
  return 0;
}

export function branchLinguisticSimilarity(brA: string, brB: string): number {
  if (!brA || !brB) return 0.15;
  if (brA === brB) return 0.8;
  if (fam(brA) === fam(brB)) return 0.45;
  if (phylum(brA) === phylum(brB)) return 0.2;
  return 0;
}

const relGroup = (c: string): number => {
  if ('MFBIZW'.includes(c)) return 1; // Islamic sphere
  if ('HDK'.includes(c)) return 2; // Dharmic sphere
  if ('COLPEN'.includes(c)) return 3; // Christian / post-Christian sphere
  if (c === 'T') return 4; // Traditional / syncretic
  if ('YQ'.includes(c)) return 5; // Mixed spheres
  if ('ASG'.includes(c)) return 7; // East Asian traditions
  return 6;
};

const isShiaLike = (c: string): boolean => 'IZW'.includes(c);

export function religiousSimilarity(a: string, b: string): number {
  if (!a || !b) return 0.3;
  if (a === b) return 1;
  const x = relGroup(a);
  const y = relGroup(b);
  if (x === 1 && y === 1) {
    return a === 'B' || b === 'B' || isShiaLike(a) !== isShiaLike(b) ? 0.6 : 0.85;
  }
  if (x === y && x < 4) {
    return x === 2 && (a === 'D' || b === 'D') ? 0.6 : 0.72;
  }
  if (x === 5 || y === 5) return x === y ? 0.9 : 0.5;
  if (x === 4 || y === 4) return x === y ? 0.85 : 0.35;
  if (x === 7 || y === 7) {
    if (x === y) return 0.65;
    if (x === 2 && (a === 'D' || b === 'D')) return 0.55;
  }
  return 0.12;
}

/**
 * Computes cultural, religious, historical polity, and geographic affinity (0..100)
 * between two kingdoms for realistic diplomacy and alliances.
 */
export function computeKingdomAffinity(
  A: Kingdom,
  B: Kingdom,
  dataset: AtlasDataset | null
): CulturalAffinity {
  const regA = A.regId != null && dataset ? dataset.regions[A.regId] : null;
  const regB = B.regId != null && dataset ? dataset.regions[B.regId] : null;

  const linguistic =
    regA && regB
      ? linguisticSimilarity(regA, regB)
      : branchLinguisticSimilarity(A.br, B.br);

  const religious = religiousSimilarity(A.rel, B.rel);

  const setPoA = new Set(A.po || []);
  const sharedPoIds = (B.po || []).filter((p) => setPoA.has(p));
  const maxPo = Math.max(1, Math.min((A.po || []).length, (B.po || []).length));
  const historical =
    sharedPoIds.length > 0
      ? Math.min(1, sharedPoIds.length / maxPo + 0.12 * (sharedPoIds.length - 1))
      : 0;

  const setWbA = new Set(A.wb || []);
  const sharedWb = (B.wb || []).some((w) => setWbA.has(w));
  const geography = (A.z && B.z && A.z === B.z ? 0.65 : 0.15) + (sharedWb ? 0.35 : 0);

  const raw =
    linguistic * 0.35 +
    religious * 0.25 +
    historical * 0.24 +
    geography * 0.16;

  const score = Math.round(Math.max(1, Math.min(99, raw * 100)));
  const sharedPolities = dataset
    ? sharedPoIds.slice(0, 3).map((id) => dataset.polities[id]).filter(Boolean)
    : [];

  return {
    score,
    linguistic,
    religious,
    historical,
    geography,
    sharedPolities,
  };
}

/**
 * Computes how naturally compatible a given region is with a ruling kingdom
 * for realistic provincial unrest and secession mechanics.
 */
export function computeRegionContinuity(
  region: RegionMeta,
  kingdom: Kingdom,
  dataset: AtlasDataset | null
): number {
  const kReg = kingdom.regId != null && dataset ? dataset.regions[kingdom.regId] : null;
  const L = kReg
    ? linguisticSimilarity(region, kReg)
    : branchLinguisticSimilarity(region.b, kingdom.br);
  const Rl = religiousSimilarity(region.r, kingdom.rel);

  const kPo = new Set(kingdom.po || []);
  const sharedPo = region.po.filter((p) => kPo.has(p)).length;
  const H = sharedPo > 0 ? Math.min(1, 0.55 + 0.15 * sharedPo) : 0;

  const kWb = new Set(kingdom.wb || []);
  const sharedWb = region.wb.some((w) => kWb.has(w));
  const G = (region.z === kingdom.z ? 0.55 : 0.15) + (sharedWb ? 0.45 : 0);

  const raw = L * 0.35 + Rl * 0.25 + H * 0.24 + G * 0.16;
  return Math.round(Math.max(1, Math.min(98, raw * 100)));
}

export function hex2rgb(h: string): [number, number, number] {
  let s = String(h).replace('#', '');
  if (s.length === 3) {
    s = s
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const n = parseInt(s, 16);
  if (Number.isNaN(n)) return [120, 140, 160];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}
