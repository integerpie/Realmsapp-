import type {
  Alliance,
  Animal,
  AnimalType,
  AtlasDataset,
  City,
  CulturalAffinity,
  HoverInfo,
  Kingdom,
  MapLens,
  RegionMeta,
  Relation,
  ScenarioPreset,
  SimSnapshot,
  SimUnit,
  Stance,
  ToolId,
  WorldGridData,
} from '../types/atlas';
import {
  computeKingdomAffinity,
  computeRegionContinuity,
  hex2rgb,
  hslToRgb,
} from './continuity';
import { drawTerrainToCanvas, generateTerrain } from './worldGen';
import { ZB, ZB_DEFAULT } from './zones';

const PREFIXES = [
  'Ar', 'Bel', 'Cor', 'Dun', 'Eth', 'Fal', 'Gor', 'Hel', 'Ith', 'Kar',
  'Lun', 'Mor', 'Nor', 'Os', 'Pyr', 'Ral', 'Sol', 'Tar', 'Vor', 'Zan',
];
const SUFFIXES = ['ia', 'land', 'mark', 'gard', 'heim', 'ora', 'on'];
const CITY_SUFFIXES = ['ton', 'burg', 'ford', 'haven', 'wick', 'stead'];

const rnd = <T>(a: T[]): T => a[(Math.random() * a.length) | 0];

export const TOOL_DEFS: Array<{
  id: ToolId | 'sep';
  icon: string;
  label: string;
  desc: string;
  group?: string;
}> = [
  { id: 'pan', icon: '✋', label: 'Pan', desc: 'Pan the map: drag to move, scroll or + / − to zoom' },
  { id: 'inspect', icon: '👆', label: 'Inspect', desc: 'Inspect: click a city or territory to select its kingdom' },
  { id: 'found', icon: '👑', label: 'Found', desc: 'Found a new kingdom on unclaimed land (adopts native region)' },
  { id: 'city', icon: '🏙', label: 'City', desc: 'Add a city to the selected kingdom' },
  { id: 'settle', icon: '🚶', label: 'Settle', desc: 'Send settlers from the selected kingdom to a spot' },
  { id: 'bless', icon: '✨', label: 'Bless', desc: 'Bless the nearest city (+10 population)' },
  { id: 'people', icon: '👤', label: 'Migrants', desc: 'Send migrants to the selected kingdom' },
  { id: 'claim', icon: '🚩', label: 'Claim', desc: 'Draw borders: paint land for the selected kingdom' },
  { id: 'unclaim', icon: '⬜', label: 'Erase', desc: 'Erase borders (land becomes unclaimed)' },
  { id: 'sep', icon: '', label: 'Terrain', desc: 'Terrain', group: 'Terrain' },
  { id: 'raise', icon: '⛰', label: 'Raise', desc: 'Raise land elevation (drag)' },
  { id: 'lower', icon: '🌊', label: 'Lower', desc: 'Lower land elevation (drag)' },
  { id: 'grass', icon: '🌱', label: 'Grass', desc: 'Paint fertile plains (drag)' },
  { id: 'forest', icon: '🌲', label: 'Forest', desc: 'Paint forest (drag)' },
  { id: 'water', icon: '💧', label: 'Water', desc: 'Paint sea/water (drag)' },
  { id: 'sand', icon: '🏖', label: 'Arid', desc: 'Paint desert/arid sand (drag)' },
  { id: 'mount', icon: '🗻', label: 'Peak', desc: 'Paint mountain range (drag)' },
  { id: 'sep', icon: '', label: 'Statecraft', desc: 'Statecraft', group: 'Statecraft' },
  { id: 'target', icon: '🎯', label: 'Target', desc: 'Target one enemy city: selected kingdom focuses attacks there' },
  { id: 'blockade', icon: '⚓', label: 'Blockade', desc: 'Blockade an enemy coastal city with a warship' },
  { id: 'capital', icon: '🏛', label: 'Capital', desc: 'Move a kingdom capital to this city' },
  { id: 'annex', icon: '🧲', label: 'Annex', desc: 'Transfer a city to the selected kingdom' },
  { id: 'incite', icon: '✊', label: 'Incite', desc: 'Incite a city to revolt along native cultural lines' },
  { id: 'free', icon: '🕊', label: 'Free', desc: 'Grant a non-capital city peaceful independence' },
  { id: 'sep', icon: '', label: 'Wildlife', desc: 'Wildlife', group: 'Wildlife' },
  { id: 'sheep', icon: '🐑', label: 'Sheep', desc: 'Spawn sheep herds' },
  { id: 'deer', icon: '🦌', label: 'Deer', desc: 'Spawn deer' },
  { id: 'wolf', icon: '🐺', label: 'Wolves', desc: 'Spawn wolf packs' },
  { id: 'fish', icon: '🐟', label: 'Fish', desc: 'Spawn coastal fish shoals' },
  { id: 'sep', icon: '', label: 'Disasters', desc: 'Disasters', group: 'Disasters' },
  { id: 'volc', icon: '🌋', label: 'Volcano', desc: 'Erupt a volcano' },
  { id: 'quake', icon: '💥', label: 'Quake', desc: 'Trigger a tectonic earthquake' },
  { id: 'fire', icon: '🔥', label: 'Wildfire', desc: 'Ignite a wildfire' },
  { id: 'plague', icon: '☠', label: 'Plague', desc: 'Unleash a plague' },
  { id: 'flood', icon: '🌧', label: 'Flood', desc: 'Trigger a coastal flood' },
  { id: 'smite', icon: '☄', label: 'Meteor', desc: 'Meteor strike: destroys cities, units, and land' },
];

export const BRUSH_TOOLS = new Set<ToolId>([
  'raise', 'lower', 'grass', 'forest', 'water', 'sand', 'mount', 'claim', 'unclaim',
]);

export class RealmapSimulation {
  readonly wd: number;
  readonly ht: number;
  readonly N: number;
  readonly x0: number;
  readonly lat0: number;
  readonly res: number;
  readonly atlas: AtlasDataset;
  readonly baseRegId: Int16Array;

  hh: Float32Array;
  ff: Uint8Array;
  own: Int16Array;
  claim: Int16Array;
  comp: Int16Array;
  csz: number[] = [];

  K: Kingdom[] = [];
  C: City[] = [];
  U: SimUnit[] = [];
  AN: Animal[] = [];
  R: Record<string, Relation> = {};
  BL: Alliance[] = [];
  LOG: string[] = [];
  USED: Set<string> = new Set();

  tick = 0;
  nid = 0;
  cid = 0;
  sel = -1;
  dT = true;
  dC = true;
  dO = true;
  ovSig = '';
  private ovVer = 0;
  private ovImg: ImageData | null = null;
  private kMap: Map<number, Kingdom> = new Map();

  auto = true;
  aid = true;
  nowar = false;
  norev = false;
  lens: MapLens = 'realms';
  preset: ScenarioPreset = 'global';
  allianceSelection: number[] | null = null;
  hintMessage = 'Tap any city or realm to inspect. Drag to pan, pinch to zoom.';

  // Precomputed fast pathfinding buffers (zero GC allocation per path)
  private visitStamp: Uint32Array;
  private visitId = 1;
  private prevBuf: Int32Array;
  private queueBuf: Int32Array;

  // Affinity cache per diplomacy cycle
  private affinityCache: Map<string, CulturalAffinity> = new Map();

  constructor(atlas: AtlasDataset, grid: WorldGridData) {
    this.atlas = atlas;
    this.wd = grid.w;
    this.ht = grid.h;
    this.N = this.wd * this.ht;
    this.x0 = grid.x0;
    this.lat0 = grid.lat0;
    this.res = grid.res;

    // Decode little-endian Int16Array from base64
    const bin = atob(grid.regB64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const view = new DataView(bytes.buffer);
    this.baseRegId = new Int16Array(this.N);
    for (let i = 0; i < this.N; i++) {
      this.baseRegId[i] = view.getInt16(i * 2, true);
    }

    this.hh = new Float32Array(this.N);
    this.ff = new Uint8Array(this.N);
    this.own = new Int16Array(this.N).fill(-1);
    this.claim = new Int16Array(this.N).fill(-1);
    this.comp = new Int16Array(this.N).fill(-1);

    this.visitStamp = new Uint32Array(this.N);
    this.prevBuf = new Int32Array(this.N);
    this.queueBuf = new Int32Array(this.N);
  }

  idx = (a: number, b: number) => b * this.wd + a;
  ok = (a: number, b: number) => a >= 0 && b >= 0 && a < this.wd && b < this.ht;
  walk = (i: number) => this.hh[i] >= 0.4 && this.hh[i] < 0.9;
  kget = (id: number) => this.kMap.get(id) || null;
  kn = (id: number) => this.kMap.get(id)?.name ?? '?';

  private rebuildKMap() {
    this.kMap.clear();
    for (const k of this.K) this.kMap.set(k.id, k);
  }

  cellLL(i: number, j: number): [number, number] {
    return [this.x0 + (i + 0.5) * this.res, this.lat0 - (j + 0.5) * this.res];
  }

  say(m: string) {
    this.LOG.unshift(`Y${(this.tick / 70) | 0} · ${m}`);
    if (this.LOG.length > 250) this.LOG.length = 250;
  }

  regionAtCell(i: number, j: number): RegionMeta | null {
    if (!this.ok(i, j)) return null;
    const rid = this.baseRegId[this.idx(i, j)];
    return rid >= 0 ? this.atlas.regions[rid] || null : null;
  }

  private getRegionFromLL(lon: number, lat: number, maxDeg = 7): RegionMeta | null {
    const cl = Math.cos((lat * Math.PI) / 180);
    let best: RegionMeta | null = null;
    let bd = maxDeg;
    for (const r of this.atlas.regions) {
      if (this.USED.has(r.name)) continue;
      const d = Math.hypot((r.cx - lon) * cl, r.cy - lat);
      if (d < bd) {
        bd = d;
        best = r;
      }
    }
    return best;
  }

  unusedRegion(px: number, py: number, rad = 9): RegionMeta | null {
    const exact = this.regionAtCell(px, py);
    if (exact && !this.USED.has(exact.name)) return exact;
    const [lon, lat] = this.cellLL(px, py);
    return this.getRegionFromLL(lon, lat, rad);
  }

  snapLand(lon: number, lat: number): [number, number] | null {
    const i0 = Math.round((lon - this.x0) / this.res - 0.5);
    const j0 = Math.round((this.lat0 - lat) / this.res - 0.5);
    for (let r = 0; r < 5; r++) {
      let best: [number, number, number] | null = null;
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const a = i0 + di;
          const b = j0 + dj;
          if (!this.ok(a, b)) continue;
          const i = this.idx(a, b);
          if (this.walk(i) && this.hh[i] < 0.78) {
            const sc = Math.abs(di) + Math.abs(dj);
            if (!best || sc < best[0]) best = [sc, a, b];
          }
        }
      }
      if (best) return [best[1], best[2]];
    }
    return null;
  }

  brColor(b: string, id: number): [number, number, number] {
    const e = this.atlas.branches[b];
    const base = e ? hex2rgb(e[1]) : hslToRgb((id * 137.5) % 360, 0.7, 0.5);
    const f = 0.76 + ((id * 29) % 9) * 0.055;
    return [
      Math.max(0, Math.min(255, Math.round(base[0] * f))),
      Math.max(0, Math.min(255, Math.round(base[1] * f))),
      Math.max(0, Math.min(255, Math.round(base[2] * f))),
    ];
  }

  private filterRegionByPreset(r: RegionMeta, preset: ScenarioPreset): boolean {
    if (preset === 'global') return true;
    if (preset === 'empty') return false;
    if (preset === 'old_world') {
      return r.cx >= -20 && r.cx <= 99 && r.cy >= -37 && r.cy <= 58;
    }
    if (preset === 'asia') {
      return r.cx >= 34 && r.cx <= 152 && r.cy >= -12 && r.cy <= 56;
    }
    if (preset === 'europe') {
      return r.cx >= -25 && r.cx <= 50 && r.cy >= 34 && r.cy <= 72;
    }
    if (preset === 'africa') {
      return r.cx >= -20 && r.cx <= 52 && r.cy >= -36 && r.cy <= 38;
    }
    if (preset === 'americas') {
      return r.cx <= -30;
    }
    return true;
  }

  world(preset: ScenarioPreset = this.preset) {
    this.preset = preset;
    generateTerrain(
      this.wd,
      this.ht,
      this.lat0,
      this.res,
      this.baseRegId,
      this.atlas,
      this.hh,
      this.ff
    );
    this.dT = true;
    this.dC = true;
    this.dO = true;
    this.K = [];
    this.kMap.clear();
    this.C = [];
    this.U = [];
    this.R = {};
    this.LOG = [];
    this.AN = [];
    this.BL = [];
    this.own.fill(-1);
    this.claim.fill(-1);
    this.sel = -1;
    this.tick = 0;
    this.nid = 0;
    this.cid = 0;
    this.ovVer = 0;
    this.USED = new Set();
    this.affinityCache.clear();
    this.mkComp();

    if (preset !== 'empty') {
      // Uniformly shuffle eligible regions so every continent has balanced, uncrowded coverage
      const candidates = this.atlas.regions
        .filter((r) => this.filterRegionByPreset(r, preset))
        .slice()
        .sort(() => Math.random() - 0.5);

      const minSpacing = preset === 'global' ? 7.2 : 4.6;
      const maxKingdoms = preset === 'global' ? 250 : 200;
      const spots: Array<[number, number]> = [];

      for (const r of candidates) {
        if (spots.length >= maxKingdoms) break;
        if (this.USED.has(r.name)) continue;
        const p = this.snapLand(r.cx, r.cy);
        if (!p) continue;
        if (spots.some((s) => Math.hypot(s[0] - p[0], s[1] - p[1]) < minSpacing)) continue;
        spots.push(p);
        this.newK(p[0], p[1], r);
      }
    }

    this.updOwn();
    this.sel = this.K.length ? this.K[0].id : -1;
    const labelMap: Record<ScenarioPreset, string> = {
      global: 'across the globe',
      old_world: 'across Africa, Arabia, South Asia, and Europe',
      asia: 'across Asia and the Indo-Pacific',
      europe: 'across Europe and the Mediterranean',
      africa: 'across Africa and the Red Sea',
      americas: 'across the Americas',
      empty: 'on an unclaimed Earth',
    };
    this.say(
      this.K.length
        ? `🌍 ${this.K.length} peoples awaken ${labelMap[preset]}.`
        : '🌍 An unclaimed Earth awaits your founding kingdoms.'
    );
    this.hintMessage = this.K.length
      ? 'Click any city to inspect its people. Scroll to zoom, drag with Pan to move.'
      : 'Pick 👑 Found and click any land to crown the first kingdom.';
  }

  mkComp() {
    this.comp.fill(-1);
    this.csz = [];
    let n = 0;
    const q = this.queueBuf;
    for (let s = 0; s < this.N; s++) {
      if (this.comp[s] >= 0 || !this.walk(s)) continue;
      let head = 0;
      let tail = 0;
      q[tail++] = s;
      this.comp[s] = n;
      while (head < tail) {
        const i = q[head++];
        const a = i % this.wd;
        const b = (i / this.wd) | 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const na = a + dx;
            const nb = b + dy;
            if (!this.ok(na, nb)) continue;
            const j = nb * this.wd + na;
            if (this.comp[j] < 0 && this.walk(j)) {
              this.comp[j] = n;
              q[tail++] = j;
            }
          }
        }
      }
      this.csz[n++] = tail;
    }
    this.dC = false;
  }

  /**
   * High-speed stamped BFS pathfinder with horizontal Pacific wrap for maritime routes.
   */
  path(a: number, b: number, isSea = false): number[] | null {
    if (a < 0 || b < 0) return null;
    if (a === b) return [];
    const stamp = ++this.visitId;
    if (stamp === 0xffffffff) {
      this.visitStamp.fill(0);
      this.visitId = 1;
    }
    const vStamp = this.visitId;
    const prev = this.prevBuf;
    const q = this.queueBuf;
    let head = 0;
    let tail = 0;
    q[tail++] = a;
    this.visitStamp[a] = vStamp;
    prev[a] = a;

    let found = false;
    const maxVisit = isSea ? 26000 : 18000;
    while (head < tail && tail < maxVisit) {
      const i = q[head++];
      if (i === b) {
        found = true;
        break;
      }
      const ax = i % this.wd;
      const ay = (i / this.wd) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        const nb = ay + dy;
        if (nb < 0 || nb >= this.ht) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          let na = ax + dx;
          if (isSea) {
            // Allow maritime wrap across the Pacific / Bering Strait
            if (na < 0) na = this.wd - 1;
            else if (na >= this.wd) na = 0;
          } else if (na < 0 || na >= this.wd) {
            continue;
          }
          const j = nb * this.wd + na;
          if (this.visitStamp[j] !== vStamp && (isSea ? this.hh[j] < 0.4 : this.walk(j))) {
            this.visitStamp[j] = vStamp;
            prev[j] = i;
            q[tail++] = j;
          }
        }
      }
    }

    if (!found) return null;
    const p: number[] = [];
    for (let cur = b; cur !== a; cur = prev[cur]) {
      p.push(cur);
      if (p.length > this.N) return null;
    }
    return p.reverse();
  }

  peekRel(a: number, b: number): Relation {
    const k = a < b ? `${a}-${b}` : `${b}-${a}`;
    return (
      this.R[k] || { s: 'peace', v: 0, a: Math.min(a, b), b: Math.max(a, b) }
    );
  }

  rel(a: number, b: number): Relation {
    const k = a < b ? `${a}-${b}` : `${b}-${a}`;
    return (
      this.R[k] ||
      (this.R[k] = { s: 'peace', v: 0, a: Math.min(a, b), b: Math.max(a, b) })
    );
  }

  setRel(a: number, b: number, s: Relation['s'], v: number) {
    const r = this.rel(a, b);
    r.s = s;
    r.v = v;
  }

  getAffinity(a: Kingdom, b: Kingdom): CulturalAffinity {
    const key = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
    const hit = this.affinityCache.get(key);
    if (hit) return hit;
    const res = computeKingdomAffinity(a, b, this.atlas);
    this.affinityCache.set(key, res);
    return res;
  }

  peaceAll() {
    for (const e in this.R) {
      const r = this.R[e];
      if (r.s === 'war') {
        r.s = 'peace';
        r.v = -5;
        r.reb = 0;
      }
    }
    for (const u of this.U) {
      if (u.t === 'w' || u.t === 'ws' || u.t === 'wb') {
        const h = this.near(u.x, u.y, u.k, 999);
        const k = this.kget(u.k);
        if (h) h.pop += Math.max(0, u.n);
        if (k && u.t === 'ws') k.ships = (k.ships | 0) + 1;
        u.n = 0;
      }
    }
    this.U = this.U.filter((u) => u.n > 0);
    this.say('☮ No-war mode: every war has ended');
  }

  war(a: number, b: number, forced = false, quiet = false) {
    if (a === b) return;
    if (this.nowar && !forced) {
      if (!quiet) this.hintMessage = '☮ No-war mode is on. Only a war you declare yourself can start.';
      return;
    }
    if (this.rel(a, b).s === 'war') return;
    this.setRel(a, b, 'war', -80);
    this.say(`⚔ ${this.kn(a)} declared war on ${this.kn(b)}`);

    // Allies and vassals join realistically
    for (const k of this.K) {
      if (k.id === a || k.id === b) continue;
      const ra = this.peekRel(k.id, a).s;
      const rb = this.peekRel(k.id, b).s;
      // Vassals join overlord's wars automatically
      if (k.over === a && rb !== 'ally') this.war(k.id, b, forced, true);
      else if (k.over === b && ra !== 'ally') this.war(k.id, a, forced, true);
      else if (ra === 'ally' && rb !== 'ally') this.war(k.id, b, forced, true);
      else if (rb === 'ally' && ra !== 'ally') this.war(k.id, a, forced, true);
    }
  }

  newK(px: number, py: number, reg?: RegionMeta | null): Kingdom {
    const id = this.nid++;
    const rg = reg || this.unusedRegion(px, py, 9);
    const name = rg ? rg.name : rnd(PREFIXES) + rnd(SUFFIXES);
    const br = rg ? rg.b : '';
    const relCode = rg ? rg.r : '';
    const z = rg ? rg.z : '';
    const rgb = this.brColor(br, id);

    const k: Kingdom = {
      id,
      name,
      br,
      rel: relCode,
      z,
      regId: rg ? rg.id : null,
      rgb,
      col: `rgb(${rgb.join(',')})`,
      mil: 25 + ((Math.random() * 35) | 0),
      boats: 0,
      ships: 0,
      stance: 'neutral',
      hap: 60,
      gold: 25,
      over: null,
      emp: false,
      focus: null,
      fz: null,
      risk: 0,
      lr: 0,
      lossT: 0,
      po: rg ? [...rg.po] : [],
      wb: rg ? [...rg.wb] : [],
    };

    this.K.push(k);
    this.kMap.set(k.id, k);
    const c = this.addCity(id, px, py, 12, rg);
    this.USED.add(name);
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (
          this.ok(px + dx, py + dy) &&
          Math.hypot(dx, dy) <= 3.2 &&
          this.walk(this.idx(px + dx, py + dy))
        ) {
          this.own[this.idx(px + dx, py + dy)] = id;
        }
      }
    }
    this.ovVer++;
    this.dO = true;
    this.sel = id;
    this.say(`👑 The ${k.name} crown a ruler in ${c.name}`);
    return k;
  }

  addCity(k: number, px: number, py: number, pop: number, forcedReg?: RegionMeta | null): City {
    const nativeReg = forcedReg || this.regionAtCell(px, py);
    const c: City = {
      id: this.cid++,
      k,
      x: px,
      y: py,
      pop,
      cv: 28,
      cap: !this.C.some((o) => o.k === k),
      name: this.cityName(px, py, nativeReg),
      blk: 0,
      orig: null,
      occ: 0,
      regId: nativeReg ? nativeReg.id : null,
    };
    this.C.push(c);
    this.dO = true;
    return c;
  }

  cityName(px: number, py: number, nativeReg?: RegionMeta | null): string {
    if (nativeReg && !this.USED.has(nativeReg.name)) {
      this.USED.add(nativeReg.name);
      return nativeReg.name;
    }
    const r = this.unusedRegion(px, py, 6);
    if (r) {
      this.USED.add(r.name);
      return r.name;
    }
    return rnd(PREFIXES) + rnd(CITY_SUFFIXES);
  }

  fixCap(k: number) {
    const cs = this.C.filter((c) => c.k === k);
    if (cs.length && !cs.some((c) => c.cap)) {
      cs.sort((a, b) => b.pop - a.pop)[0].cap = true;
      this.say(`🏛 ${this.kn(k)} moved its capital to ${cs[0].name}`);
    }
  }

  dead(k: number) {
    if (this.C.some((c) => c.k === k)) return;
    const o = this.kget(k);
    if (!o) return;
    for (let i = 0; i < this.N; i++) {
      if (this.own[i] === k || this.claim[i] === k) {
        this.own[i] = -1;
        this.claim[i] = -1;
      }
    }
    this.K = this.K.filter((z) => z.id !== k);
    this.kMap.delete(k);
    this.ovVer++;
    this.dO = true;
    this.pruneBL();
    this.U = this.U.filter((u) => u.k !== k);
    for (const e in this.R) {
      if (this.R[e].a === k || this.R[e].b === k) delete this.R[e];
    }
    if (this.sel === k) {
      this.sel = this.K.length ? this.K[0].id : -1;
    }
    this.say(`☠ ${o.name} has fallen`);
  }

  rmCity(c: City) {
    this.C = this.C.filter((o) => o !== c);
    this.fixCap(c.k);
    this.dead(c.k);
    this.dO = true;
  }

  near(px: number, py: number, k: number | null, maxDist: number): City | null {
    let b: City | null = null;
    let bd = maxDist;
    for (const c of this.C) {
      if (k != null && c.k !== k) continue;
      const d = Math.hypot(c.x - px, c.y - py);
      if (d < bd) {
        bd = d;
        b = c;
      }
    }
    return b;
  }

  area(hx: number, hy: number, r: number, f: (idx: number, dist: number) => void) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d = Math.hypot(dx, dy);
        if (d <= r && this.ok(hx + dx, hy + dy)) f(this.idx(hx + dx, hy + dy), d);
      }
    }
  }

  hurt(hx: number, hy: number, r: number, f: number, msg: string, kill: boolean) {
    this.say(msg);
    for (const c of this.C.slice()) {
      if (Math.hypot(c.x - hx, c.y - hy) <= r) {
        c.pop *= f;
        if (c.pop < 4) {
          this.say(`💀 ${c.name} was destroyed`);
          this.rmCity(c);
        }
      }
    }
    if (kill) {
      this.U = this.U.filter((u) => Math.hypot(u.x - hx, u.y - hy) > r);
      this.AN.forEach((z) => {
        if (Math.hypot(z.x - hx, z.y - hy) <= r) z.dead = 1;
      });
    }
    this.dT = true;
    this.dC = true;
  }

  aok(t: AnimalType, i: number) {
    return t === 'fish'
      ? this.hh[i] < 0.4 && this.hh[i] > 0.15
      : this.walk(i) && this.hh[i] >= 0.45 && this.hh[i] < 0.8;
  }

  ani() {
    for (const a of this.AN) {
      if (a.dead || Math.random() < 0.5) continue;
      const p = a.x + ((Math.random() * 3) | 0) - 1;
      const q = a.y + ((Math.random() * 3) | 0) - 1;
      if (this.ok(p, q) && this.aok(a.t, this.idx(p, q))) {
        a.x = p;
        a.y = q;
      }
      if (a.t === 'wolf') {
        if (--a.f <= 0) {
          a.dead = 1;
          continue;
        }
        const z = this.AN.find(
          (o) =>
            !o.dead &&
            o.t !== 'wolf' &&
            o.t !== 'fish' &&
            Math.abs(o.x - a.x) < 2 &&
            Math.abs(o.y - a.y) < 2
        );
        if (z) {
          z.dead = 1;
          a.f = 30;
          if (this.AN.length < 180 && Math.random() < 0.4) {
            this.AN.push({ t: 'wolf', x: a.x, y: a.y, f: 30 });
          }
        }
        const u = this.U.find((o) => o.t !== 'w' && Math.hypot(o.x - a.x, o.y - a.y) < 1.5);
        if (u && Math.random() < 0.25) {
          u.n -= 1;
          this.say('🐺 Wolves attacked travelers');
        }
      } else if (Math.random() < 0.015 && this.AN.length < 180) {
        this.AN.push({ t: a.t, x: a.x, y: a.y, f: 30 });
      }
    }
    this.AN = this.AN.filter((a) => !a.dead);
  }

  /**
   * Realistic border expansion: favors plains, river basins, and culturally compatible lands;
   * slowed by deserts, mountains, and steep elevation.
   */
  grow() {
    const L: Record<number, number[]> = {};
    for (let i = 0; i < this.N; i++) {
      const o = this.own[i];
      if (o < 0) continue;
      if (!this.walk(i)) {
        this.own[i] = -1;
        this.claim[i] = -1;
        continue;
      }
      (L[o] || (L[o] = [])).push(i);
    }

    const csByK = new Map<number, City[]>();
    for (const c of this.C) {
      let arr = csByK.get(c.k);
      if (!arr) {
        arr = [];
        csByK.set(c.k, arr);
      }
      arr.push(c);
      const i = this.idx(c.x, c.y);
      if (this.own[i] !== c.k && this.claim[i] < 0) {
        this.own[i] = c.k;
        (L[c.k] || (L[c.k] = [])).push(i);
      }
    }

    for (const k of this.K) {
      const cs = csByK.get(k.id) || [];
      const l = L[k.id] || [];
      const bud = cs.reduce((s, c) => s + 12 + c.pop * 3.1, 0);
      if (!cs.length) continue;

      if (l.length < bud) {
        const tries = 55 + cs.length * 22;
        for (let t = 0; t < tries; t++) {
          const i = l[(Math.random() * l.length) | 0];
          if (i == null) break;
          const a = (i % this.wd) + ((Math.random() * 3) | 0) - 1;
          const b = ((i / this.wd) | 0) + ((Math.random() * 3) | 0) - 1;
          if (!this.ok(a, b)) continue;
          const j = this.idx(a, b);
          const h = this.hh[j];
          if (
            this.own[j] >= 0 ||
            !this.walk(j) ||
            !cs.some((c) => this.comp[this.idx(c.x, c.y)] === this.comp[j])
          ) {
            continue;
          }
          // Terrain & cultural compatibility modifier
          let prob = h < 0.45 ? 0.38 : h >= 0.78 ? 0.1 : this.ff[j] ? 0.48 : 0.88;
          const rid = this.baseRegId[j];
          if (rid >= 0) {
            const reg = this.atlas.regions[rid];
            if (reg) {
              const hasWb = reg.wb.some((w) => k.wb.includes(w));
              if (hasWb) prob = Math.min(0.95, prob + 0.12);
              if (reg.b === k.br) prob = Math.min(0.95, prob + 0.08);
            }
          }
          if (Math.random() < prob) {
            this.own[j] = k.id;
            l.push(j);
          }
        }
      } else if (l.length > bud * 1.12) {
        for (let t = 0; t < 25; t++) {
          const i = l[(Math.random() * l.length) | 0];
          const a = i % this.wd;
          const b = (i / this.wd) | 0;
          if (this.claim[i] >= 0 || cs.some((c) => c.x === a && c.y === b)) continue;
          if (
            (a > 0 && this.own[i - 1] !== k.id) ||
            (a < this.wd - 1 && this.own[i + 1] !== k.id) ||
            (b > 0 && this.own[i - this.wd] !== k.id) ||
            (b < this.ht - 1 && this.own[i + this.wd] !== k.id)
          ) {
            this.own[i] = -1;
          }
        }
      }
    }
  }

  updOwn() {
    this.grow();
    for (let i = 0; i < this.N; i++) {
      const o = this.own[i];
      if (o < 0) continue;
      const a = i % this.wd;
      const b = (i / this.wd) | 0;
      if (
        (a === 0 || this.own[i - 1] !== o) &&
        (a === this.wd - 1 || this.own[i + 1] !== o) &&
        (b === 0 || this.own[i - this.wd] !== o) &&
        (b === this.ht - 1 || this.own[i + this.wd] !== o)
      ) {
        this.own[i] = -1;
        if (this.claim[i] === o) this.claim[i] = -1;
      }
    }
    this.ovVer++;
    this.dO = false;
  }

  lnd(a: number, b: number): number {
    let bi = -1;
    let bd = 99;
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (!this.ok(a + dx, b + dy)) continue;
        const i = this.idx(a + dx, b + dy);
        const d = Math.hypot(dx, dy);
        if (this.walk(i) && d < bd) {
          bd = d;
          bi = i;
        }
      }
    }
    return bi;
  }

  shore(a: number, b: number, r = 2): number {
    let bi = -1;
    let bd = 99;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (!this.ok(a + dx, b + dy)) continue;
        const i = this.idx(a + dx, b + dy);
        const d = Math.hypot(dx, dy);
        if (this.hh[i] < 0.4 && d < bd) {
          bd = d;
          bi = i;
        }
      }
    }
    return bi;
  }

  settle(c: City, tx?: number, ty?: number): number {
    if (c.pop < 12 || this.U.length > 800) return 0;
    let best: [number, number] | null = null;
    let bs = -1;
    const tr = tx == null ? 48 : 1;
    const ci = this.comp[this.idx(c.x, c.y)];
    const kk = this.kget(c.k);
    if (!kk) return 0;
    const nav = kk.boats > 0 && this.shore(c.x, c.y, 3) >= 0;

    for (let t = 0; t < tr; t++) {
      let a: number;
      let b: number;
      if (tx == null) {
        const an = Math.random() * Math.PI * 2;
        const d = 6 + Math.random() * (nav ? 28 : 14);
        a = Math.round(c.x + Math.cos(an) * d);
        b = Math.round(c.y + Math.sin(an) * d);
      } else {
        a = tx;
        b = ty!;
      }
      if (!this.ok(a, b)) continue;
      const i = this.idx(a, b);
      if (
        !this.walk(i) ||
        (this.comp[i] !== ci && !(nav && this.shore(a, b, 3) >= 0)) ||
        (this.own[i] >= 0 && this.own[i] !== c.k) ||
        this.C.some((o) => Math.hypot(o.x - a, o.y - b) < 5)
      ) {
        continue;
      }
      let s = Math.random() * 2.5;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (this.ok(a + dx, b + dy)) {
            const h = this.hh[this.idx(a + dx, b + dy)];
            if (h >= 0.45 && h < 0.78) s++;
          }
        }
      }
      // Bonus for river basin / homeland affinity
      const rid = this.baseRegId[i];
      if (rid >= 0) {
        const reg = this.atlas.regions[rid];
        if (reg && reg.wb.some((w) => kk.wb.includes(w))) s += 2;
      }
      if (s > bs) {
        bs = s;
        best = [a, b];
      }
    }

    if (!best) return 0;
    const far = this.comp[this.idx(best[0], best[1])] !== ci;
    const sc = this.shore(c.x, c.y, 3);
    const p = far
      ? this.path(sc, this.shore(best[0], best[1], 3), true)
      : this.path(this.idx(c.x, c.y), this.idx(best[0], best[1]), false);
    if (!p) return 0;
    if (far) kk.boats--;
    c.pop -= 7;
    this.U.push({
      t: far ? 'b' : 's',
      k: c.k,
      x: far ? sc % this.wd : c.x,
      y: far ? (sc / this.wd) | 0 : c.y,
      p,
      pi: 0,
      n: 7,
      tx: best[0],
      ty: best[1],
    });
    return 1;
  }

  overseas(c: City): number {
    const k = this.kget(c.k);
    if (!k || c.pop < 16 || this.U.length > 800) return 0;
    const sc = this.shore(c.x, c.y, 3);
    if (sc < 0) return 0;
    if (!(k.boats > 0)) {
      if ((k.gold || 0) >= 22) {
        k.gold -= 22;
        k.boats = 1;
      } else return 0;
    }

    const ci = this.comp[this.idx(c.x, c.y)];
    let best = -1;
    let bd = 1e9;
    // Realistic overseas range: favor reachable coastal spots within reasonable maritime distance
    for (let t = 0; t < 350; t++) {
      const i = (Math.random() * this.N) | 0;
      const a = i % this.wd;
      const b = (i / this.wd) | 0;
      if (
        !this.walk(i) ||
        this.comp[i] === ci ||
        this.own[i] >= 0 ||
        this.shore(a, b, 2) < 0 ||
        this.C.some((o) => Math.hypot(o.x - a, o.y - b) < 6)
      ) {
        continue;
      }
      const d = Math.hypot(a - c.x, b - c.y);
      if (d < 85 && d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best < 0) return 0;
    const a = best % this.wd;
    const b = (best / this.wd) | 0;
    const p = this.path(sc, this.shore(a, b, 2), true);
    if (!p) return 0;
    k.boats--;
    c.pop -= 7;
    this.U.push({
      t: 'b',
      k: c.k,
      x: sc % this.wd,
      y: (sc / this.wd) | 0,
      p,
      pi: 0,
      n: 7,
      tx: a,
      ty: b,
    });
    this.say(`⛵ ${k.name} set sail to colonize overseas`);
    return 1;
  }

  arrive(u: SimUnit) {
    const home = this.near(u.x, u.y, u.k, 999);
    const vk = this.kget(u.k);
    if (vk) {
      if (u.t === 'b') vk.boats++;
      if (u.t === 'ws') vk.ships++;
    }
    if (u.t === 'm') {
      if (home) home.pop += u.n;
      return;
    }
    if (u.t === 's' || u.t === 'b') {
      const tx = u.tx ?? u.x;
      const ty = u.ty ?? u.y;
      const i = this.idx(tx, ty);
      if (
        this.walk(i) &&
        (this.own[i] < 0 || this.own[i] === u.k) &&
        !this.C.some((o) => Math.hypot(o.x - tx, o.y - ty) < 4) &&
        vk
      ) {
        const c = this.addCity(u.k, tx, ty, u.n);
        this.say(`🏕 ${this.kn(u.k)} founded ${c.name}`);
      } else if (home) {
        home.pop += u.n;
      }
      return;
    }

    const t = this.C.find((c) => c.id === u.cid);
    if (
      t &&
      t.k !== u.k &&
      this.rel(u.k, t.k).s === 'war' &&
      u.t === 'ws' &&
      Math.hypot(t.x - u.x, t.y - u.y) > 3
    ) {
      const l = this.lnd(u.x, u.y);
      const p = l >= 0 ? this.path(l, this.idx(t.x, t.y), false) : null;
      if (p && this.U.length < 400) {
        this.U.push({
          t: 'w',
          k: u.k,
          x: l % this.wd,
          y: (l / this.wd) | 0,
          p,
          pi: 0,
          n: u.n,
          s: u.s,
          cid: u.cid,
        });
        this.say(`🚢 ${this.kn(u.k)} troops landed near ${t.name}`);
      } else if (home) {
        home.pop += u.n;
      }
      return;
    }

    if (!t || t.k === u.k || this.rel(u.k, t.k).s !== 'war') {
      if (t && t.k === u.k) t.pop += u.n;
      else if (home) home.pop += u.n;
      return;
    }

    const attK = this.kget(u.k);
    const defK = this.kget(t.k);
    if (!attK || !defK) return;

    // Terrain & fortification modifiers for realistic siege defense
    const tIdx = this.idx(t.x, t.y);
    const h = this.hh[tIdx];
    const terrainMult = h >= 0.76 ? 1.35 : this.ff[tIdx] ? 1.15 : 1.0;
    const blkPenalty = t.blk > 0 ? 0.85 : 1.0;
    const rebelBuff = defK.rebel && this.tick - defK.rebel < 3000 ? 1.6 : 1.0;

    const ma = attK.mil;
    const mb = defK.mil;
    const A = u.n * ma * (0.65 + (attK.hap ?? 55) / 150);
    const D =
      (t.pop * 0.55 * mb * terrainMult * blkPenalty * rebelBuff) +
      (t.cap ? 55 : 16);

    if (A > D) {
      const old = t.k;
      const sv = Math.max(2, u.n * (1 - D / A));
      t.cap = false;
      t.orig = old;
      t.occ = this.tick;
      t.k = u.k;
      // Preserve realistic civilian population after siege
      t.pop = Math.max(5, t.pop * 0.65 + sv * 0.9 + (u.s || 0));

      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const a = t.x + dx;
          const b = t.y + dy;
          if (this.ok(a, b)) {
            const j = this.idx(a, b);
            if (this.own[j] === old && this.claim[j] < 0) this.own[j] = u.k;
          }
        }
      }
      this.say(`🚩 ${this.kn(u.k)} captured ${t.name} from ${this.kn(old)}`);
      defK.mil = Math.max(1, defK.mil - 5);
      defK.hap = Math.max(0, (defK.hap ?? 55) - 10);
      defK.lossT = 70;
      attK.hap = Math.min(100, (attK.hap ?? 55) + 6);
      this.fixCap(old);
      this.dead(old);
      this.dO = true;
    } else {
      if (u.t === 'ws' && vk && Math.random() < 0.45) {
        vk.ships = Math.max(0, (vk.ships | 0) - 1);
      }
      t.pop = Math.max(2, t.pop - (A / Math.max(10, mb)) * 0.45);
      this.say(`🛡 ${t.name} repelled ${this.kn(u.k)}`);
    }
  }

  units() {
    for (const u of this.U) {
      if (u.pi < u.p.length) {
        const i = u.p[u.pi++];
        u.x = i % this.wd;
        u.y = (i / this.wd) | 0;
        // Realistic attrition for land armies crossing harsh mountains or deep deserts
        if (u.t === 'w' && this.tick % 4 === 0) {
          const h = this.hh[i];
          const rid = this.baseRegId[i];
          const z = rid >= 0 ? ZB[this.atlas.regions[rid]?.z] : null;
          if (h >= 0.78 || (z && z.a > 0.75)) {
            u.n = Math.max(0.5, u.n - 0.14);
          }
        }
      } else if (
        u.t === 'wb' &&
        this.C.some((c) => c.id === u.cid && this.rel(u.k, c.k).s === 'war')
      ) {
        u.sit = 1;
      } else {
        u.done = 1;
      }
    }

    // Field battles between opposing armies
    for (const a of this.U) {
      if (a.t[0] !== 'w' || a.n <= 0) continue;
      for (const b of this.U) {
        if (
          b.t[0] !== 'w' ||
          b.n <= 0 ||
          a.k === b.k ||
          this.rel(a.k, b.k).s !== 'war'
        ) {
          continue;
        }
        if (Math.hypot(a.x - b.x, a.y - b.y) < 2 && Math.random() < 0.5) {
          const ma = this.kget(a.k)?.mil || 30;
          const mb = this.kget(b.k)?.mil || 30;
          a.n -= (mb / Math.max(5, ma)) * 1.1;
          b.n -= (ma / Math.max(5, mb)) * 1.1;
        }
      }
    }

    const dn = this.U.filter((u) => u.done && u.n > 0);
    this.U = this.U.filter((u) => !u.done && u.n > 0);
    dn.forEach((u) => this.arrive(u));
  }

  econ() {
    const atWarSet = new Set<number>();
    const warCountMap = new Map<number, number>();
    for (const e in this.R) {
      const r = this.R[e];
      if (r.s === 'war') {
        atWarSet.add(r.a);
        atWarSet.add(r.b);
        warCountMap.set(r.a, (warCountMap.get(r.a) || 0) + 1);
        warCountMap.set(r.b, (warCountMap.get(r.b) || 0) + 1);
      }
    }
    const blkCountMap = new Map<number, number>();
    for (const u of this.U) {
      if (u.t === 'wb' && u.sit && u.cid != null) {
        blkCountMap.set(u.cid, (blkCountMap.get(u.cid) || 0) + 1);
      }
    }
    const hasAnimals = this.AN.length > 0;

    for (const c of this.C.slice()) {
      const ci = this.idx(c.x, c.y);
      if (!this.walk(ci)) {
        this.say(`🌊 ${c.name} was swallowed by the sea`);
        this.rmCity(c);
        continue;
      }

      // Realistic carrying capacity factoring terrain, forest, water basins, aridity & port access
      let f = 0;
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          if (!this.ok(c.x + dx, c.y + dy)) continue;
          const i = this.idx(c.x + dx, c.y + dy);
          const h = this.hh[i];
          if (h >= 0.45 && h < 0.78) f += this.ff[i] ? 0.78 : 1.05;
          else if (h >= 0.4 && h < 0.45) f += 0.35;
        }
      }

      const reg = c.regId != null ? this.atlas.regions[c.regId] : null;
      const z = reg ? ZB[reg.z] || ZB_DEFAULT : ZB_DEFAULT;
      const riverBonus = reg && reg.wb.length > 0 ? 9 : 0;
      const portBonus = this.shore(c.x, c.y, 2) >= 0 ? 6 : 0;
      const aridPenalty = z.a > 0.65 ? 0.68 : z.a > 0.4 ? 0.85 : 1.0;

      c.cv = Math.max(
        12,
        (16 + f * 0.65 + riverBonus + portBonus + (c.cap ? 14 : 0)) * aridPenalty
      );

      c.pop +=
        c.pop < c.cv
          ? Math.max(0.14, c.pop * 0.065 * (1 - c.pop / c.cv))
          : -(c.pop - c.cv) * 0.08;

      c.blk = blkCountMap.get(c.id) || 0;
      if (c.blk) {
        c.pop = Math.max(2, c.pop - c.blk * 1.1);
        if (Math.random() < 0.08) this.say(`⚓ ${c.name} is under naval blockade`);
      }

      if (!c.blk && portBonus > 0 && c.pop > 12) {
        const k = this.kget(c.k);
        if (k && (k.boats | 0) + (k.ships | 0) < 16 && k.gold > 25 && Math.random() < (k.stance === 'aggressive' ? 0.22 : 0.14)) {
          k.gold -= 22;
          const atWar = atWarSet.has(k.id);
          if ((k.mil > 26 || atWar) && Math.random() < 0.55) {
            k.ships = (k.ships | 0) + 1;
          } else {
            k.boats = (k.boats | 0) + 1;
          }
          c.pop = Math.max(4, c.pop - 1.5);
        }
      }

      if (hasAnimals) {
        const q = this.AN.find(
          (a) => a.t !== 'wolf' && a.t !== 'fish' && !a.dead && Math.hypot(a.x - c.x, a.y - c.y) < 6
        );
        if (q && Math.random() < 0.28) {
          q.dead = 1;
          c.pop += 1.5;
        }
      }

      if (this.auto && this.C.length < 750 && c.pop > c.cv * 0.72 && c.pop > 14 && Math.random() < 0.25) {
        this.settle(c);
      }
    }

    this.kEcon(warCountMap);
  }

  kEcon(warCountMap?: Map<number, number>) {
    const denom = Math.max(1, this.K.length - 1);
    const hapSorted = this.K.slice().sort((a, b) => (b.hap || 0) - (a.hap || 0));
    const milSorted = this.K.slice().sort((a, b) => (b.mil || 0) - (a.mil || 0));
    const goldSorted = this.K.slice().sort((a, b) => (b.gold || 0) - (a.gold || 0));
    const hapRank = new Map<number, number>();
    const milRank = new Map<number, number>();
    const goldRank = new Map<number, number>();
    hapSorted.forEach((z, idx) => hapRank.set(z.id, idx / denom));
    milSorted.forEach((z, idx) => milRank.set(z.id, idx / denom));
    goldSorted.forEach((z, idx) => goldRank.set(z.id, idx / denom));

    const csByK = new Map<number, City[]>();
    for (const c of this.C) {
      let arr = csByK.get(c.k);
      if (!arr) {
        arr = [];
        csByK.set(c.k, arr);
      }
      arr.push(c);
    }

    const vassalCountByK = new Map<number, number>();
    for (const z of this.K) {
      if (z.over != null) {
        vassalCountByK.set(z.over, (vassalCountByK.get(z.over) || 0) + 1);
      }
    }

    const wc = warCountMap || new Map<number, number>();
    if (!warCountMap) {
      for (const e in this.R) {
        const r = this.R[e];
        if (r.s === 'war') {
          wc.set(r.a, (wc.get(r.a) || 0) + 1);
          wc.set(r.b, (wc.get(r.b) || 0) + 1);
        }
      }
    }

    for (const k of this.K) {
      const cs = csByK.get(k.id) || [];
      const nw = wc.get(k.id) || 0;
      const bk = cs.filter((c) => c.blk).length;
      const pp = cs.reduce((s, c) => s + c.pop, 0);
      if (k.hap == null) k.hap = 60;
      if (k.gold == null) k.gold = 30;

      // Tax income + naval/military upkeep + overextension
      const inc =
        cs.reduce((s, c) => s + (c.blk ? 0 : c.pop * 0.032), 0) *
        (0.45 + k.hap / 110);
      const overext = Math.max(0, cs.length - 8) * 0.45;
      const up =
        k.mil * 0.014 * (1 + cs.length * 0.18) +
        ((k.boats | 0) + (k.ships | 0) * 2) * 0.28 +
        nw * (1.1 + k.mil * 0.02) +
        overext;

      k.gold = Math.max(-250, Math.min(800, k.gold + inc - up));

      const cost = 25 + k.mil * 1.15;
      if (k.gold > cost + 20 && inc > up && k.mil < 92) {
        k.gold -= cost;
        k.mil += 1 + (k.stance === 'aggressive' ? 0.5 : 0);
      }

      k.mil = Math.max(
        1,
        Math.min(
          100,
          k.mil -
            0.04 -
            Math.max(0, k.mil - (14 + Math.sqrt(pp) * 5)) * 0.028 -
            (k.gold < 0 ? 0.35 : 0)
        )
      );

      // Compute cultural divergence across owned cities for realistic unrest
      let culturalFriction = 0;
      let occupiedCount = 0;
      for (const c of cs) {
        const isRecentOcc = c.occ > 0 && this.tick - c.occ < 3500 && c.orig !== k.id;
        if (isRecentOcc) occupiedCount++;
        if (c.regId != null) {
          const reg = this.atlas.regions[c.regId];
          if (reg) {
            const cont = computeRegionContinuity(reg, k, this.atlas);
            if (cont < 42) culturalFriction += (42 - cont) / 42;
          }
        }
      }

      const ov = cs.reduce((s, c) => s + c.pop / (c.cv || 30), 0) / Math.max(1, cs.length);
      const tg =
        62 +
        (k.gold > 0 ? Math.min(12, k.gold / 12) : -20) -
        nw * 6.5 -
        bk * 6 -
        Math.max(0, cs.length - 6) * 2.1 -
        Math.max(0, ov - 1.1) * 22 -
        (k.stance === 'aggressive' ? 3 : 0) -
        ((k.lossT | 0) > 0 ? 12 : 0) -
        occupiedCount * 2.6 -
        culturalFriction * 1.4 +
        (nw ? 0 : 6);

      k.lossT = Math.max(0, (k.lossT | 0) - 1);
      k.hap = Math.max(0, Math.min(100, k.hap + (tg - k.hap) * 0.08));
      if (k.fz) {
        k.gold = k.fz.g;
        k.mil = k.fz.m;
        k.hap = k.fz.h;
      }

      const sc =
        ((hapRank.get(k.id) ?? 0.5) +
          (milRank.get(k.id) ?? 0.5) +
          (goldRank.get(k.id) ?? 0.5)) /
        3;

      const wasE = k.emp;
      k.emp = (vassalCountByK.get(k.id) || 0) >= 2;
      if (k.emp && !wasE) this.say(`🏰 ${k.name} has become an empire`);
      if (wasE && !k.emp) this.say(`${k.name} is no longer an empire`);

      if (k.over != null) {
        const ovLord = this.kget(k.over);
        if (!ovLord) {
          k.over = null;
        } else {
          // Vassal pays tribute only when solvent
          if (k.gold > 0) {
            const tb = Math.max(0, inc * 0.12);
            k.gold -= tb;
            ovLord.gold = (ovLord.gold || 0) + tb;
          }
          if (!this.norev && k.hap < 28 && Math.random() < 0.008) {
            k.over = null;
            this.say(`🔥 ${k.name} broke free from ${ovLord.name}`);
            this.war(k.id, ovLord.id);
          }
        }
      }

      // Opportunistic aggressive expansion (realistic power threshold)
      if (
        this.aid &&
        !this.nowar &&
        cs.length >= 4 &&
        !nw &&
        k.stance === 'aggressive' &&
        Math.random() < 0.003
      ) {
        const wk = this.K.find(
          (z) =>
            z.id !== k.id &&
            !z.over &&
            z.mil < k.mil * 0.62 &&
            (csByK.get(z.id)?.length || 0) <= 3 &&
            this.peekRel(k.id, z.id).s === 'peace' &&
            this.getAffinity(k, z).score < 58
        );
        if (wk) this.war(k.id, wk.id);
      }

      // Subjugation / vassalization peace offer
      if (cs.length >= 4 && nw && Math.random() < 0.025) {
        const vs = this.K.find(
          (z) =>
            z.id !== k.id &&
            !z.over &&
            this.rel(k.id, z.id).s === 'war' &&
            z.mil < k.mil * 0.55 &&
            (csByK.get(z.id)?.length || 0) <= 2
        );
        if (vs) {
          this.setRel(k.id, vs.id, 'peace', 0);
          this.vassal(k.id, vs.id);
        }
      }

      if (nw && Math.random() < 0.05 * nw) {
        if ((k.ships | 0) > 0 && Math.random() < 0.5) {
          k.ships--;
        } else if ((k.boats | 0) > 0) {
          k.boats--;
        }
      }

      const big = 1 + Math.min(1.4, (cs.length - 1) * 0.1 + pp / 450);
      k.risk =
        cs.length > 1
          ? Math.min(
              99,
              ((k.hap < 55 ? ((55 - k.hap) / 55) * (0.2 + sc * 1.4) * 45 : 0) +
                occupiedCount * 7 +
                culturalFriction * 6 +
                Math.max(0, cs.length - 7) * 4) *
                big
            )
          : 0;

      if (
        !this.norev &&
        k.risk > 8 &&
        this.tick - (k.lr | 0) > 1200 / (1 + cs.length * 0.12) &&
        Math.random() < (k.risk / 100) * 0.035
      ) {
        const cp = cs.find((c) => c.cap) || cs[0];
        const wt = (c: City) => {
          const occBonus = c.occ && this.tick - c.occ < 3500 && c.orig !== k.id ? 900 : 0;
          const reg = c.regId != null ? this.atlas.regions[c.regId] : null;
          const cultPenalty = reg ? (100 - computeRegionContinuity(reg, k, this.atlas)) * 4 : 0;
          return occBonus + cultPenalty + Math.hypot(c.x - cp.x, c.y - cp.y);
        };
        const rb = cs.filter((c) => !c.cap && c.pop >= 7).sort((p, q) => wt(q) - wt(p))[0];
        if (rb) {
          k.lr = this.tick;
          this.secede(
            rb,
            1 +
              (Math.random() < cs.length * 0.07 ? 1 : 0) +
              (Math.random() < cs.length * 0.03 ? 1 : 0)
          );
        }
      }
    }
  }

  mkAlliance(m: number[], customName?: string) {
    const nm = customName?.trim() || `League of ${this.kn(m[0])} & ${this.kn(m[1])}`;
    this.BL.push({ id: this.cid++, name: nm, m: [...m] });
    for (const a of m) {
      for (const b of m) {
        if (a < b) this.setRel(a, b, 'ally', Math.max(60, this.rel(a, b).v));
      }
    }
    this.say(`🤝 The ${nm} was formed: ${m.map((id) => this.kn(id)).join(', ')}`);
  }

  vassal(a: number, b: number) {
    const A = this.kget(a);
    const B = this.kget(b);
    if (!A || !B || a === b || B.over === a) return;
    if (A.over === b) A.over = null;
    B.over = a;
    this.setRel(a, b, 'ally', 60);
    for (const k of this.K) if (k.over === b) k.over = a;
    this.say(`🏰 ${B.name} became a vassal of ${A.name}`);
  }

  trade(r: Relation) {
    const a = this.kget(r.a);
    const b = this.kget(r.b);
    if (!a || !b) return;
    const popA = this.C.filter((c) => c.k === a.id).reduce((s, c) => s + c.pop, 0);
    const popB = this.C.filter((c) => c.k === b.id).reduce((s, c) => s + c.pop, 0);
    const maritime = a.boats > 0 && b.boats > 0 ? 1.35 : 1.0;
    const gain = Math.min(8, Math.max(1.5, Math.sqrt(Math.max(1, popA * popB)) * 0.08 * maritime));
    a.gold = (a.gold || 0) + gain;
    b.gold = (b.gold || 0) + gain;
    r.v = Math.min(100, r.v + 4);
  }

  secede(c: City, nw?: number) {
    if (this.norev) {
      this.hintMessage = '🛑 No-revolt mode is on, so no city can revolt.';
      return;
    }
    if (c.orig != null && c.orig !== c.k && this.kget(c.orig)) {
      const o = c.k;
      const prevOwner = this.kget(o);
      c.k = c.orig;
      c.occ = 0;
      c.orig = null;
      c.pop = Math.max(c.pop * 0.75, 4);
      if (prevOwner) {
        prevOwner.lossT = 60;
        prevOwner.hap = Math.max(0, (prevOwner.hap ?? 55) - 6);
      }
      this.say(`✊ ${c.name} rose up against ${this.kn(o)} and rejoined ${this.kn(c.k)}`);
      this.dO = true;
      return;
    }
    this.uprising(this.kget(c.k), nw || 1, c);
  }

  uprising(o: Kingdom | null, nw: number, seed?: City | null, cw = false) {
    if (!o || this.norev) return;
    const al = this.C.filter((c) => c.k === o.id);
    if (al.length < 2) return;
    let pool = Math.random() < (cw ? 0.15 : 0.03) ? al.slice() : al.filter((c) => !c.cap);
    if (!pool.length) return;
    const cp = al.find((c) => c.cap) || al[0];
    const sv = this.sel;
    const ns: Kingdom[] = [];
    const dc = (a: City, b: City) => Math.hypot(a.x - b.x, a.y - b.y);

    for (let w = 0; w < nw && pool.length; w++) {
      const sz = Math.max(
        1,
        Math.round(pool.length * (cw ? Math.random() : Math.random() ** 2))
      );
      const s =
        w === 0 && seed && pool.includes(seed)
          ? seed
          : pool.slice().sort((p, q) => dc(q, cp) - dc(p, cp))[0];
      const grp = pool
        .filter((c) => dc(c, s) < (sz > 3 ? 65 : 28))
        .sort((p, q) => dc(p, s) - dc(q, s))
        .slice(0, sz);
      if (!grp.includes(s)) grp.unshift(s);

      pool = pool.filter((c) => !grp.includes(c));
      const pp = s.pop;
      const nm = s.name;
      const nativeReg = s.regId != null ? this.atlas.regions[s.regId] : null;

      this.C = this.C.filter((z) => z !== s);
      const k = this.newK(s.x, s.y, nativeReg);
      const nc = this.C[this.C.length - 1];
      nc.pop = pp;
      nc.name = nm;
      nc.regId = s.regId;

      for (const g of grp) {
        if (g !== s) {
          g.k = k.id;
          g.cap = false;
          g.occ = 0;
          g.orig = null;
        }
      }
      k.stance = rnd<Stance>(['peaceful', 'neutral', 'aggressive']);
      k.mil = Math.max(10, o.mil * 0.85);
      k.gold = 40;
      k.hap = 72;
      k.rebel = this.tick;
      ns.push(k);
      this.say(
        `🔥 ${grp.length > 1 ? `${grp.length} cities around ${nm}` : nm} rebelled against ${o.name} and formed ${k.name}`
      );
    }

    this.sel = sv;
    o.hap = Math.max(0, (o.hap ?? 55) - 9 * ns.length);
    this.dO = true;

    const all = ns.concat(
      this.K.filter(
        (z) =>
          z.id !== o.id &&
          !ns.includes(z) &&
          this.rel(z.id, o.id).s === 'war' &&
          this.rel(z.id, o.id).reb
      )
    );
    if (all.length > 1) {
      for (const a of all) {
        for (const b of all) {
          if (a.id < b.id) this.setRel(a.id, b.id, 'ally', 70);
        }
      }
      const ln = `${o.name} Uprising League`;
      const L = this.BL.find((b) => b.name === ln);
      if (L) {
        for (const z of all) if (!L.m.includes(z.id)) L.m.push(z.id);
      } else {
        this.BL.push({ id: this.cid++, name: ln, m: all.map((z) => z.id) });
      }
    }

    for (const z of this.K) {
      if (z.id === o.id || all.includes(z)) continue;
      const r0 = this.rel(z.id, o.id);
      if (r0.s === 'war' || r0.v < -35) {
        for (const n of ns) {
          this.setRel(z.id, n.id, 'ally', 60);
          n.mil += 4;
          n.gold += 12;
        }
        this.say(`🕵 ${z.name} backs the rebels against ${o.name}`);
      }
    }

    for (const n of ns) {
      this.war(n.id, o.id);
      const rr = this.rel(n.id, o.id);
      rr.reb = 1;
      rr.t0 = this.tick;
    }
    this.fixCap(o.id);
    this.dead(o.id);
  }

  pruneBL() {
    this.BL = this.BL.filter((b) => {
      b.m = b.m.filter((id) => this.kget(id));
      if (b.m.length >= 2) return true;
      this.say(`💔 The ${b.name} dissolved`);
      return false;
    });
  }

  balance() {
    this.pruneBL();
    if (this.K.length < 2) return;
    const n = this.C.length;
    const cnt: Record<number, number> = {};
    for (const c of this.C) cnt[c.k] = (cnt[c.k] | 0) + 1;

    for (const k of this.K) {
      const m = cnt[k.id] | 0;
      if (
        !this.norev &&
        m >= 4 &&
        (k.hap ?? 55) < 28 &&
        this.tick - (k.lr | 0) > 1200 &&
        Math.random() < 0.035 + m * 0.006
      ) {
        k.lr = this.tick;
        this.say(`💥 Civil war breaks out in ${k.name}!`);
        this.uprising(k, 2 + ((Math.random() * Math.min(3, m >> 1)) | 0), null, true);
      }
    }

    this.BL = this.BL.filter(
      (b) =>
        !b.name.startsWith('Coalition against ') ||
        this.K.some(
          (z) => `Coalition against ${z.name}` === b.name && (cnt[z.id] | 0) >= n * 0.28
        )
    );

    if (this.nowar) return;
    const H = this.K.slice().sort((a, b) => (cnt[b.id] | 0) - (cnt[a.id] | 0))[0];
    if (!H || (cnt[H.id] | 0) < 9 || (cnt[H.id] | 0) < n * 0.36) return;
    const nm = `Coalition against ${H.name}`;
    if (this.BL.some((b) => b.name === nm)) return;

    const o = this.K.filter(
      (z) => z.id !== H.id && z.over !== H.id && H.over !== z.id
    )
      .sort((a, b) => (cnt[b.id] | 0) - (cnt[a.id] | 0))
      .slice(0, 5);
    if (o.length < 2) return;

    for (const a of o) {
      for (const b of o) {
        if (a.id < b.id) this.setRel(a.id, b.id, 'ally', 65);
      }
    }
    this.BL.push({ id: this.cid++, name: nm, m: o.map((z) => z.id) });
    this.say(`🛡 ${o.map((z) => z.name).join(', ')} formed a coalition against ${H.name}`);
    for (const z of o) this.war(z.id, H.id);
  }

  /**
   * Realistic military dispatch:
   * - Land armies march across shared continents (`comp`)
   * - Naval invasions embark ONLY from genuine coastal port cities (`shore <= 3`)—no inland teleportation!
   */
  wars() {
    if (this.U.length > 380) return;
    for (const e in this.R) {
      const r = this.R[e];
      if (r.s !== 'war') continue;
      for (const [a, b] of [
        [r.a, r.b],
        [r.b, r.a],
      ]) {
        const A = this.kget(a);
        const B = this.kget(b);
        if (!A || !B) continue;
        const jp = { aggressive: 0.85, neutral: 0.58, peaceful: 0.3 }[A.stance || 'neutral'];
        const fc = A.focus != null ? this.C.find((z) => z.id === A.focus && z.k === b) : null;
        const df = B.focus != null ? this.C.find((z) => z.id === B.focus && z.k === a) : null;

        for (const c of this.C) {
          if (c.k !== a || c.pop < 14 || Math.random() > 0.42) continue;
          if (!(df && Math.hypot(df.x - c.x, df.y - c.y) < 16) && Math.random() > jp) continue;

          const ci = this.comp[this.idx(c.x, c.y)];
          const cand = fc ? [fc] : this.C.filter((o) => o.k === b);
          const ds = (o: City) => Math.hypot(o.x - c.x, o.y - c.y);
          const land = cand
            .filter((o) => this.comp[this.idx(o.x, o.y)] === ci)
            .sort((p, q) => ds(p) - ds(q))[0];
          const n = Math.min(14, (c.pop * 0.38) | 0);

          if (land && ds(land) < 95) {
            const p = this.path(this.idx(c.x, c.y), this.idx(land.x, land.y), false);
            if (!p) continue;
            c.pop -= n;
            this.U.push({ t: 'w', k: a, x: c.x, y: c.y, p, pi: 0, n, cid: land.id });
            continue;
          }

          // Naval launch ONLY from real coastal port cities (shore radius <= 3)
          const sc = this.shore(c.x, c.y, 3);
          if (sc < 0 || c.pop < 16) continue;
          if (!(A.ships > 0)) {
            if ((A.gold || 0) >= 25) {
              A.gold -= 25;
              A.ships = 1;
            } else continue;
          }

          const t = cand
            .filter((o) => this.shore(o.x, o.y, 4) >= 0)
            .sort((p, q) => ds(p) - ds(q))[0];
          if (!t) continue;
          const p = this.path(sc, this.shore(t.x, t.y, 4), true);
          if (!p) continue;
          A.ships--;
          const sx = c.pop > 26 ? 6 : 0;
          c.pop -= n + sx;
          this.U.push({
            t: 'ws',
            k: a,
            x: sc % this.wd,
            y: (sc / this.wd) | 0,
            p,
            pi: 0,
            n,
            s: sx,
            cid: t.id,
          });
        }
      }
    }
  }

  /**
   * Ethnosphere-driven Diplomacy:
   * - Linguistic, religious, and historical polity affinity cushion border friction and foster alliances
   * - Realpolitik power balance prevents tiny 1-city realms from suicidally declaring war on superpowers
   */
  diplo() {
    this.affinityCache.clear();
    const ct: Record<string, number> = {};
    for (let i = 0; i < this.N; i++) {
      const o = this.own[i];
      if (o < 0) continue;
      const a = i % this.wd;
      const right = a < this.wd - 1 ? i + 1 : -1;
      const down = i + this.wd < this.N ? i + this.wd : -1;
      for (const j of [right, down]) {
        if (j < 0 || this.own[j] < 0 || this.own[j] === o) continue;
        const key = o < this.own[j] ? `${o}-${this.own[j]}` : `${this.own[j]}-${o}`;
        ct[key] = (ct[key] || 0) + 1;
      }
    }

    const popMap: Record<number, number> = {};
    for (const c of this.C) popMap[c.k] = (popMap[c.k] || 0) + c.pop;

    for (const e in this.R) {
      const r = this.R[e];
      const A = this.kget(r.a);
      const B = this.kget(r.b);
      if (!A || !B) continue;
      const borderContacts = ct[e] || 0;
      const aff = this.getAffinity(A, B);

      if (r.s === 'war') {
        r.v = Math.min(100, r.v + 7);
        if (r.reb && this.tick - (r.t0 || 0) > 420) {
          const parent = A.rebel ? B : A;
          if (Math.random() < 0.22 + (parent.hap < 45 ? 0.25 : 0) + (parent.gold < 0 ? 0.15 : 0)) {
            r.reb = 0;
            this.setRel(r.a, r.b, 'peace', -5);
            this.say(`👑 ${A.name} and ${B.name} signed peace: the rebels won independence`);
            continue;
          }
        }
        const sa = A.stance;
        const sb = B.stance;
        const exhausted = A.hap < 35 || B.hap < 35 || A.gold < -20 || B.gold < -20;
        const pc =
          (sa === 'peaceful' || sb === 'peaceful' ? 0.68 : sa === 'aggressive' || sb === 'aggressive' ? 0.16 : 0.36) +
          (exhausted ? 0.25 : 0) +
          (aff.score > 65 ? 0.12 : 0);
        if (r.v > -22 && Math.random() < pc) {
          this.setRel(r.a, r.b, 'peace', -10);
          this.say(`🕊 ${A.name} and ${B.name} signed a peace treaty`);
        }
      } else if (r.s === 'ally') {
        r.v = Math.min(100, r.v + 1.5);
        this.trade(r);
      } else {
        // Peaceful interaction: trade + cultural affinity vs border friction
        const hasMaritime = A.boats > 0 && B.boats > 0;
        if (r.v > -25 && (borderContacts > 0 || hasMaritime)) {
          this.trade(r);
        }

        // High cultural/religious/historical affinity cushions border friction
        const affFactor = aff.score / 100; // 0.01 .. 0.99
        if (borderContacts > 0) {
          const friction = 5.5 * (1 - affFactor * 0.65);
          r.v = Math.max(-100, r.v - friction);
        } else {
          r.v -= Math.sign(r.v) * (affFactor > 0.55 ? 0.4 : 1.5);
        }

        // Natural kin/co-religionist alliance formation
        if (
          borderContacts > 0 &&
          aff.score >= 68 &&
          r.v >= 45 &&
          A.stance !== 'aggressive' &&
          B.stance !== 'aggressive' &&
          Math.random() < 0.06
        ) {
          this.setRel(A.id, B.id, 'ally', Math.max(60, r.v));
          this.say(`🤝 ${A.name} and ${B.name} forged a cultural alliance`);
          continue;
        }

        const ag = A.stance === 'aggressive' || B.stance === 'aggressive';
        const nt = A.stance === 'neutral' || B.stance === 'neutral';
        if (ag) r.v -= 2.8 * (1 - affFactor * 0.45);

        const thresh = ag ? -30 - affFactor * 32 : nt ? -62 - affFactor * 26 : -95;
        if (borderContacts > 0 && r.v <= thresh && Math.random() < 0.42) {
          // Realpolitik power check: don't declare suicidal wars unless aggressive or comparable power
          const pA = A.mil * (10 + (popMap[A.id] || 10));
          const pB = B.mil * (10 + (popMap[B.id] || 10));
          const ratio = Math.min(pA, pB) / Math.max(1, Math.max(pA, pB));
          if (ratio > 0.36 || ag) {
            this.war(r.a, r.b);
          }
        }
      }
    }
  }

  step() {
    this.tick++;
    if (this.dC) this.mkComp();
    this.units();
    if (this.tick % 5 === 0 || this.dO) this.updOwn();
    if (this.tick % 7 === 0) this.econ();
    if (this.tick % 35 === 0 && this.auto) {
      for (const c of this.C.slice()) {
        if (
          this.C.length < 950 &&
          c.pop > (c.cv || 30) * 0.55 &&
          Math.random() < (this.kget(c.k)?.emp ? 0.45 : 0.22)
        ) {
          this.overseas(c);
        }
      }
    }
    if (this.tick % 2 === 0) this.ani();
    if (this.tick % 20 === 0) this.wars();
    if (this.tick % 70 === 0 && this.aid) {
      this.diplo();
      this.balance();
    }
  }

  act(a: number, b: number, t: string, renameValue = ''): void {
    if (t.startsWith('bx')) {
      const B = this.BL.find((z) => z.id === a);
      if (B) {
        if (t === 'bx+') {
          if (this.kget(b) && !B.m.includes(b)) {
            for (const o of B.m) this.setRel(o, b, 'ally', 60);
            B.m.push(b);
            this.say(`🤝 ${this.kn(b)} joined the ${B.name}`);
          }
        } else if (t === 'bx-') {
          if (B.m.includes(b)) {
            B.m = B.m.filter((z) => z !== b);
            for (const o of B.m) this.setRel(o, b, 'peace', 0);
            this.say(`${this.kn(b)} left the ${B.name}`);
            this.pruneBL();
          }
        } else {
          this.BL = this.BL.filter((z) => z !== B);
          this.say(`The ${B.name} was dissolved`);
        }
      }
      return;
    }

    if (t === 'vas' || t === 'rls') {
      const A = this.kget(a);
      const B = this.kget(b);
      if (A && B) {
        if (t === 'vas') this.vassal(a, b);
        else if (B.over === a) {
          B.over = null;
          this.say(`🕊 ${B.name} was released by ${A.name}`);
        }
      }
      return;
    }

    if (t === 'rn') {
      const k = this.kget(a);
      const v = renameValue.trim();
      if (k && v) {
        this.say(`✏ ${k.name} is now called ${v}`);
        k.name = v;
      }
      return;
    }

    if (['tr', 'untr', 'bt', 'sh', 'st0', 'st1', 'st2', 'all', 'g+', 'g-', 'h+', 'h-', 'frz', 'rev'].includes(t)) {
      const k = this.kget(a);
      if (!k) return;
      if (t === 'frz') {
        k.fz = k.fz ? null : { g: k.gold || 0, m: k.mil, h: k.hap ?? 55 };
        this.say(k.fz ? `🧊 ${k.name}: stats frozen` : `🔥 ${k.name} thawed`);
      } else if (t === 'rev') {
        const cp = this.C.find((c) => c.k === k.id && c.cap);
        const cs = this.C.filter((c) => c.k === k.id && !c.cap);
        if (cp && cs.length) {
          this.secede(cs.sort((p, q) => Math.hypot(q.x - cp.x, q.y - cp.y) - Math.hypot(p.x - cp.x, p.y - cp.y))[0]);
        } else {
          this.say('No non-capital city can revolt');
        }
      } else if (t === 'g+') k.gold = (k.gold || 0) + 50;
      else if (t === 'g-') k.gold = Math.max(-80, (k.gold || 0) - 50);
      else if (t === 'h+') k.hap = Math.min(100, (k.hap ?? 55) + 10);
      else if (t === 'h-') k.hap = Math.max(0, (k.hap ?? 55) - 10);
      else if (t === 'tr') k.mil = Math.min(100, k.mil + 10);
      else if (t === 'untr') k.mil = Math.max(1, k.mil - 10);
      else if (t === 'bt') k.boats = (k.boats | 0) + 1;
      else if (t === 'sh') k.ships = (k.ships | 0) + 1;
      else if (t === 'all') {
        k.focus = null;
        this.say(`🌐 ${k.name} now fights whole kingdoms`);
      } else {
        k.stance = (['peaceful', 'neutral', 'aggressive'] as Stance[])[Number(t[2])];
        this.say(`${k.name} is now ${k.stance}`);
      }
      if (k.fz) k.fz = { g: k.gold || 0, m: k.mil, h: k.hap ?? 55 };
      return;
    }

    const r = this.rel(a, b);
    if (t === 'war') {
      const ka = this.kget(a);
      if (ka) ka.focus = null;
      this.war(a, b, true);
    } else if (t === 'peace' && r.s === 'war') {
      this.setRel(a, b, 'peace', -10);
      this.say(`🕊 ${this.kn(a)} and ${this.kn(b)} made peace`);
    } else if (t === 'ally') {
      if (r.s === 'war') this.say('Cannot ally while at war');
      else if (r.s !== 'ally') {
        this.setRel(a, b, 'ally', Math.max(r.v, 50));
        this.say(`🤝 ${this.kn(a)} allied with ${this.kn(b)}`);
      }
    } else if (t === 'brk' && r.s === 'ally') {
      this.setRel(a, b, 'peace', 0);
      this.say(`✂ ${this.kn(a)} broke its alliance with ${this.kn(b)}`);
    } else if (t === 'gift') {
      r.v = Math.min(100, r.v + 25);
    } else if (t === 'ins') {
      r.v = Math.max(-100, r.v - 25);
    }
  }

  paintBrush(hx: number, hy: number, tool: ToolId, brush: number) {
    for (let dy = -brush; dy <= brush; dy++) {
      for (let dx = -brush; dx <= brush; dx++) {
        const a = hx + dx;
        const b = hy + dy;
        if (!this.ok(a, b) || Math.hypot(dx, dy) > brush - 0.3) continue;
        const i = this.idx(a, b);
        if (tool === 'raise') this.hh[i] = Math.min(1, this.hh[i] + 0.04);
        else if (tool === 'lower') this.hh[i] = Math.max(0, this.hh[i] - 0.04);
        else if (tool === 'grass') {
          this.hh[i] = Math.min(0.7, Math.max(0.5, this.hh[i]));
          this.ff[i] = 0;
        } else if (tool === 'forest') {
          this.hh[i] = Math.min(0.7, Math.max(0.5, this.hh[i]));
          this.ff[i] = 1;
        } else if (tool === 'water') {
          this.hh[i] = 0.2;
          this.ff[i] = 0;
        } else if (tool === 'sand') {
          this.hh[i] = 0.42;
          this.ff[i] = 0;
        } else if (tool === 'mount') {
          this.hh[i] = 0.82;
          this.ff[i] = 0;
        } else if (tool === 'claim') {
          if (this.sel >= 0 && this.walk(i)) {
            this.own[i] = this.sel;
            this.claim[i] = this.sel;
          }
        } else if (tool === 'unclaim') {
          this.own[i] = -1;
          this.claim[i] = -1;
        }
      }
    }
    this.dT = true;
    this.dC = true;
    this.dO = true;
  }

  handleClick(hx: number, hy: number, tool: ToolId, brush: number, kingdomNameInput = '') {
    if (!this.ok(hx, hy)) return;
    const i = this.idx(hx, hy);

    if (this.allianceSelection) {
      const c = this.near(hx, hy, null, 4);
      if (c) this.toggleAllianceMember(c.k);
      return;
    }

    if (tool === 'inspect') {
      const c = this.near(hx, hy, null, 4);
      if (c) {
        this.sel = c.k;
        this.hintMessage = `${c.name} · ${this.kn(c.k)}${c.cap ? ' (capital)' : ''} · pop ${c.pop | 0}/${c.cv | 0}`;
      } else if (this.own[i] >= 0) {
        this.sel = this.own[i];
        this.hintMessage = `Selected ${this.kn(this.sel)}`;
      }
    } else if (tool === 'found') {
      if (!this.walk(i) || this.C.some((o) => Math.hypot(o.x - hx, o.y - hy) < 3)) {
        this.hintMessage = 'Needs walkable land away from existing cities';
      } else {
        const k = this.newK(hx, hy);
        if (kingdomNameInput.trim()) k.name = kingdomNameInput.trim();
        this.hintMessage = `Founded ${k.name}`;
      }
    } else if (tool === 'city') {
      if (this.sel < 0) {
        this.hintMessage = 'Select a kingdom first';
        return;
      }
      if (!this.walk(i) || this.C.some((o) => Math.hypot(o.x - hx, o.y - hy) < 3)) {
        this.hintMessage = 'Cannot place a city there';
      } else {
        this.addCity(this.sel, hx, hy, 8);
        this.own[i] = this.sel;
      }
    } else if (tool === 'settle') {
      if (this.sel < 0) {
        this.hintMessage = 'Select a kingdom first';
        return;
      }
      const ci = this.comp[i];
      const selK = this.kget(this.sel);
      const cs = this.C.filter(
        (c) =>
          c.k === this.sel &&
          (this.comp[this.idx(c.x, c.y)] === ci ||
            ((selK?.boats || 0) > 0 && this.shore(c.x, c.y, 3) >= 0))
      ).sort((a, b) => Math.hypot(a.x - hx, a.y - hy) - Math.hypot(b.x - hx, b.y - hy));
      this.hintMessage = cs.some((c) => this.settle(c, hx, hy))
        ? 'Settlers are on the way'
        : 'Cannot settle there (needs 12+ pop and reachable free land)';
    } else if (tool === 'bless') {
      const c = this.near(hx, hy, null, 6);
      if (c) {
        c.pop += 10;
        this.hintMessage = `Blessed ${c.name} (+10 pop)`;
      }
    } else if (tool === 'people') {
      if (this.sel < 0 || !this.walk(i)) {
        this.hintMessage = 'Select a kingdom, then click walkable land';
        return;
      }
      const c = this.near(hx, hy, this.sel, 999);
      if (!c) return;
      const p = this.path(i, this.idx(c.x, c.y), false);
      if (p && this.U.length < 360) {
        this.U.push({ t: 'm', k: this.sel, x: hx, y: hy, p, pi: 0, n: 6 });
      } else {
        c.pop += 6;
      }
    } else if (tool === 'sheep' || tool === 'deer' || tool === 'wolf' || tool === 'fish') {
      for (let t = 0; t < 4; t++) {
        const a = hx + ((Math.random() * 5) | 0) - 2;
        const b = hy + ((Math.random() * 5) | 0) - 2;
        if (this.ok(a, b) && this.aok(tool, this.idx(a, b))) {
          this.AN.push({ t: tool, x: a, y: b, f: 30 });
        }
      }
    } else if (tool === 'volc') {
      this.area(hx, hy, 4, (j, d) => {
        this.hh[j] = Math.max(this.hh[j], 0.97 - d * 0.06);
        this.ff[j] = 0;
      });
      this.hurt(hx, hy, 5, 0.1, '🌋 A volcano erupted', true);
    } else if (tool === 'quake') {
      this.area(hx, hy, 9, (j) => {
        this.hh[j] = Math.max(0, Math.min(1, this.hh[j] + (Math.random() - 0.5) * 0.3));
      });
      this.hurt(hx, hy, 9, 0.65, '💥 An earthquake shook the land', false);
    } else if (tool === 'fire') {
      this.area(hx, hy, 7, (j) => {
        if (Math.random() < 0.8) this.ff[j] = 0;
      });
      this.hurt(hx, hy, 7, 0.8, '🔥 Wildfire raged', true);
    } else if (tool === 'incite') {
      const c = this.near(hx, hy, null, 4);
      if (!c) return;
      if (c.cap) {
        this.hintMessage = 'A capital cannot revolt directly — move the capital first (🏛)';
        return;
      }
      this.secede(c);
    } else if (tool === 'free') {
      const c = this.near(hx, hy, null, 4);
      if (!c) return;
      if (c.cap || this.C.filter((z) => z.k === c.k).length < 2) {
        this.hintMessage = 'Pick a non-capital city of a multi-city kingdom';
        return;
      }
      const o = c.k;
      c.orig = null;
      this.secede(c);
      const nk = this.K[this.K.length - 1];
      if (nk && nk.id !== o) {
        this.setRel(nk.id, o, 'peace', 20);
        this.rel(nk.id, o).reb = 0;
        this.say(`🕊 ${c.name} was granted peaceful independence`);
      }
    } else if (tool === 'capital') {
      const c = this.near(hx, hy, null, 4);
      if (!c) return;
      this.C.forEach((z) => {
        if (z.k === c.k) z.cap = false;
      });
      c.cap = true;
      this.say(`🏛 ${c.name} is now the capital of ${this.kn(c.k)}`);
    } else if (tool === 'annex') {
      const c = this.near(hx, hy, null, 4);
      if (!c || this.sel < 0 || c.k === this.sel) {
        this.hintMessage = 'Select a kingdom, then click a city of another kingdom';
        return;
      }
      const o = c.k;
      c.cap = false;
      c.k = this.sel;
      c.orig = null;
      c.occ = 0;
      this.say(`🧲 ${c.name} was transferred to ${this.kn(this.sel)}`);
      this.fixCap(o);
      this.dead(o);
      this.dO = true;
    } else if (tool === 'blockade') {
      const c = this.near(hx, hy, null, 4);
      const A = this.kget(this.sel);
      if (!A || !c || c.k === this.sel) {
        this.hintMessage = 'Select your kingdom, then click an enemy coastal city';
        return;
      }
      const t = this.shore(c.x, c.y, 3);
      const src = this.C.filter((z) => z.k === this.sel && z.pop >= 10 && this.shore(z.x, z.y, 3) >= 0)
        .sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y))[0];
      if (t < 0 || !(A.ships > 0) || !src) {
        this.hintMessage = 'Needs a warship, a coastal home city, and a coastal target';
        return;
      }
      const sc = this.shore(src.x, src.y, 3);
      const p = this.path(sc, t, true);
      if (!p) {
        this.hintMessage = 'No sea route available';
        return;
      }
      this.war(this.sel, c.k);
      A.ships--;
      src.pop -= 4;
      this.U.push({
        t: 'wb',
        k: this.sel,
        x: sc % this.wd,
        y: (sc / this.wd) | 0,
        p,
        pi: 0,
        n: 6,
        cid: c.id,
      });
      this.say(`⚓ ${A.name} sent a fleet to blockade ${c.name}`);
    } else if (tool === 'target') {
      const c = this.near(hx, hy, null, 4);
      const selK = this.kget(this.sel);
      if (!selK || !c || c.k === this.sel) {
        this.hintMessage = 'Select your kingdom, then click an enemy city';
        return;
      }
      selK.focus = c.id;
      this.war(this.sel, c.k);
      this.say(`🎯 ${selK.name} targets ${c.name}`);
    } else if (tool === 'plague') {
      this.hurt(hx, hy, 14, 0.5, '☠ A plague swept the region', false);
    } else if (tool === 'flood') {
      this.area(hx, hy, 9, (j) => {
        if (this.hh[j] < 0.53 && this.hh[j] >= 0.4) {
          this.hh[j] = 0.36;
          this.ff[j] = 0;
        }
      });
      this.hurt(hx, hy, 9, 0.8, '🌧 A great flood struck the coast', false);
    } else if (tool === 'smite') {
      const r = Math.max(brush, 3);
      for (const c of this.C.slice()) {
        if (Math.hypot(c.x - hx, c.y - hy) <= r) {
          c.pop -= 18;
          if (c.pop <= 0) {
            this.say(`☄ ${c.name} was obliterated`);
            this.rmCity(c);
          }
        }
      }
      this.U = this.U.filter((u) => Math.hypot(u.x - hx, u.y - hy) > r);
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const a = hx + dx;
          const b = hy + dy;
          if (this.ok(a, b) && Math.hypot(dx, dy) <= r * 0.7) {
            const j = this.idx(a, b);
            if (this.hh[j] > 0.42) this.hh[j] = 0.42;
            this.ff[j] = 0;
          }
        }
      }
      this.dT = true;
      this.dC = true;
    }
  }

  toggleAllianceMember(id: number) {
    if (!this.allianceSelection) return;
    this.allianceSelection = this.allianceSelection.includes(id)
      ? this.allianceSelection.filter((z) => z !== id)
      : [...this.allianceSelection, id];
    this.hintMessage = `Alliance members: ${this.allianceSelection.map((z) => this.kn(z)).join(', ') || 'none'}`;
  }

  hoverInfoAt(hx: number, hy: number): HoverInfo | null {
    if (!this.ok(hx, hy)) return null;
    const i = this.idx(hx, hy);
    const [lon, lat] = this.cellLL(hx, hy);
    const region = this.regionAtCell(hx, hy);
    const owner = this.own[i] >= 0 ? this.kget(this.own[i]) : null;
    const city = this.near(hx, hy, null, 2.2);

    return {
      x: hx,
      y: hy,
      lon,
      lat,
      isLand: this.hh[i] >= 0.4,
      elev: this.hh[i],
      forest: this.ff[i] === 1,
      region,
      owner,
      city,
    };
  }

  sigOverlay(): string {
    return `${this.lens}:${this.sel}:${this.K.filter((z) => z.over === this.sel).map((z) => z.id)}:${this.allianceSelection || ''}:${this.ovVer}`;
  }

  paintOverlay(oc: HTMLCanvasElement) {
    if (oc.width !== this.wd || oc.height !== this.ht) {
      oc.width = this.wd;
      oc.height = this.ht;
    }
    const ox = oc.getContext('2d');
    if (!ox) return;
    this.ovSig = this.sigOverlay();

    if (this.lens === 'terrain') {
      ox.clearRect(0, 0, this.wd, this.ht);
      return;
    }

    if (!this.ovImg || this.ovImg.width !== this.wd || this.ovImg.height !== this.ht) {
      this.ovImg = ox.createImageData(this.wd, this.ht);
    } else {
      this.ovImg.data.fill(0);
    }
    const im = this.ovImg;
    const d = im.data;
    const kc = this.kMap;

    const hs = new Set(
      this.allianceSelection && this.allianceSelection.length
        ? this.allianceSelection
        : this.kget(this.sel)
          ? [this.sel]
          : []
    );
    const sb = new Set(
      this.allianceSelection && this.allianceSelection.length
        ? []
        : this.kget(this.sel)
          ? this.K.filter((z) => z.over === this.sel).map((z) => z.id)
          : []
    );
    const anySel = hs.size > 0;

    for (let i = 0; i < this.N; i++) {
      const o = this.own[i];
      if (o < 0 || this.hh[i] < 0.4) continue;
      const k = kc.get(o);
      if (!k) continue;

      const a = i % this.wd;
      const b = (i / this.wd) | 0;
      const isEdge =
        (a > 0 && this.own[i - 1] !== o) ||
        (a < this.wd - 1 && this.own[i + 1] !== o) ||
        (b > 0 && this.own[i - this.wd] !== o) ||
        (b < this.ht - 1 && this.own[i + this.wd] !== o);

      let rgb = k.rgb;
      let al = isEdge ? 225 : 82;

      if (anySel) {
        if (hs.has(o)) {
          al = isEdge ? 255 : 145;
          if (isEdge) {
            rgb = [
              Math.round(rgb[0] + (255 - rgb[0]) * 0.48),
              Math.round(rgb[1] + (255 - rgb[1]) * 0.48),
              Math.round(rgb[2] + (255 - rgb[2]) * 0.48),
            ];
          }
        } else if (sb.has(o)) {
          al = isEdge ? 235 : 118;
          if (isEdge) {
            rgb = [
              Math.round(rgb[0] + (255 - rgb[0]) * 0.25),
              Math.round(rgb[1] + (255 - rgb[1]) * 0.25),
              Math.round(rgb[2] + (255 - rgb[2]) * 0.25),
            ];
          }
        } else {
          al = isEdge ? 140 : 38;
        }
      }

      const off = i * 4;
      d[off] = rgb[0];
      d[off + 1] = rgb[1];
      d[off + 2] = rgb[2];
      d[off + 3] = al;
    }

    ox.putImageData(im, 0, 0);
  }

  renderTerrain(tc: HTMLCanvasElement, darkMode: boolean) {
    drawTerrainToCanvas(tc, this.wd, this.ht, this.lat0, this.res, this.hh, this.ff, darkMode);
    this.dT = false;
  }

  snap(): string {
    const data: SimSnapshot = {
      tick: this.tick,
      nid: this.nid,
      cid: this.cid,
      sel: this.sel,
      K: this.K,
      C: this.C,
      R: this.R,
      U: this.U,
      AN: this.AN,
      BL: this.BL,
      LOG: this.LOG,
      used: [...this.USED],
      h: Array.from(this.hh, (v) => Math.round(v * 1000)),
      f: Array.from(this.ff),
      o: Array.from(this.own),
      c: Array.from(this.claim),
    };
    return JSON.stringify(data);
  }

  restore(s: string): boolean {
    try {
      const d = JSON.parse(s) as SimSnapshot;
      if (!d.h || d.h.length !== this.N) throw new Error('Grid dimension mismatch');
      this.K = d.K || [];
      this.rebuildKMap();
      this.C = d.C || [];
      this.R = d.R || {};
      this.U = d.U || [];
      this.AN = d.AN || [];
      this.BL = d.BL || [];
      this.LOG = d.LOG || [];
      this.USED = new Set(d.used || []);
      this.tick = d.tick || 0;
      this.nid = d.nid || 0;
      this.cid = d.cid || 0;
      this.sel = d.sel ?? -1;
      d.h.forEach((v, idx) => (this.hh[idx] = v / 1000));
      this.ff.set(d.f);
      this.own.set(d.o);
      this.claim.set(d.c);
      this.dT = true;
      this.dC = true;
      this.dO = true;
      this.affinityCache.clear();
      this.pruneBL();
      if (this.nowar) this.peaceAll();
      this.mkComp();
      this.updOwn();
      return true;
    } catch {
      this.hintMessage = 'Load failed: invalid or incompatible save data';
      return false;
    }
  }
}
