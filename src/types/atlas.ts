export type MapLens = 'realms' | 'terrain';

export type ScenarioPreset =
  | 'global'
  | 'old_world'
  | 'asia'
  | 'europe'
  | 'africa'
  | 'americas'
  | 'empty';

export type ToolId =
  | 'pan'
  | 'inspect'
  | 'found'
  | 'city'
  | 'settle'
  | 'people'
  | 'claim'
  | 'unclaim'
  | 'target'
  | 'blockade'
  | 'capital'
  | 'annex'
  | 'incite'
  | 'free'
  | 'bless'
  | 'raise'
  | 'lower'
  | 'grass'
  | 'forest'
  | 'water'
  | 'sand'
  | 'mount'
  | 'sheep'
  | 'deer'
  | 'wolf'
  | 'fish'
  | 'volc'
  | 'quake'
  | 'fire'
  | 'plague'
  | 'flood'
  | 'smite';

export type Stance = 'peaceful' | 'neutral' | 'aggressive';

export interface RegionMeta {
  id: number;
  name: string;
  b: string; // language branch code
  g: string; // language group
  v: string; // language subvariety
  r: string; // majority religion code
  z: string; // ecological zone code
  country: string;
  cx: number; // centroid longitude
  cy: number; // centroid latitude
  area: number;
  perim: number;
  pw: number;
  adj: [number, number][]; // [neighborId, sharedEdges]
  po: number[]; // historical polity indices
  wb: number[]; // river/lake basin indices
}

export interface CountryEntry {
  name: string;
  regionIds: number[];
}

export interface AtlasDataset {
  branches: Record<string, [string, string]>;
  religions: Record<string, string>;
  religionColors: Record<string, string>;
  zones: Record<string, string>;
  polities: string[];
  countries: CountryEntry[];
  regions: RegionMeta[];
}

export interface WorldGridData {
  w: number;
  h: number;
  x0: number;
  lat0: number;
  res: number;
  regB64: string;
}

export interface ZoneBiome {
  h: number; // hilliness / elevation lift
  a: number; // aridity (0..1)
  f: number; // forest density (0..1)
}

export interface CulturalAffinity {
  score: number; // 0..100
  linguistic: number;
  religious: number;
  historical: number;
  geography: number;
  sharedPolities: string[];
}

export interface Kingdom {
  id: number;
  name: string;
  br: string; // language branch code
  rel: string; // religion code
  z: string; // ecological zone code
  regId: number | null; // anchor atlas region ID
  rgb: [number, number, number];
  col: string;
  mil: number;
  boats: number;
  ships: number;
  stance: Stance;
  hap: number;
  gold: number;
  over: number | null; // overlord kingdom ID
  emp: boolean;
  focus: number | null; // target city ID
  fz: { g: number; m: number; h: number } | null;
  risk: number;
  lr: number;
  lossT: number;
  rebel?: number;
  po: number[]; // core historical polity IDs
  wb: number[]; // core river/water basin IDs
}

export interface City {
  id: number;
  k: number; // owner kingdom ID
  x: number;
  y: number;
  pop: number;
  cv: number; // carrying capacity
  cap: boolean;
  name: string;
  blk: number;
  orig: number | null; // original kingdom ID if occupied
  occ: number; // tick when captured
  regId: number | null; // native ethnosphere region ID
}

export type UnitType = 's' | 'b' | 'w' | 'ws' | 'wb' | 'm';

export interface SimUnit {
  t: UnitType;
  k: number;
  x: number;
  y: number;
  p: number[];
  pi: number;
  n: number;
  s?: number;
  tx?: number;
  ty?: number;
  cid?: number;
  sit?: number;
  done?: number;
}

export type AnimalType = 'sheep' | 'deer' | 'wolf' | 'fish';

export interface Animal {
  t: AnimalType;
  x: number;
  y: number;
  f: number;
  dead?: number;
}

export interface Relation {
  s: 'peace' | 'war' | 'ally';
  v: number; // -100 .. 100
  a: number;
  b: number;
  reb?: number;
  t0?: number;
}

export interface Alliance {
  id: number;
  name: string;
  m: number[];
}

export interface HoverInfo {
  x: number;
  y: number;
  lon: number;
  lat: number;
  isLand: boolean;
  elev: number;
  forest: boolean;
  region: RegionMeta | null;
  owner: Kingdom | null;
  city: City | null;
}

export interface SimSnapshot {
  tick: number;
  nid: number;
  cid: number;
  sel: number;
  K: Kingdom[];
  C: City[];
  R: Record<string, Relation>;
  U: SimUnit[];
  AN: Animal[];
  BL: Alliance[];
  LOG: string[];
  used: string[];
  h: number[];
  f: number[];
  o: number[];
  c: number[];
}
