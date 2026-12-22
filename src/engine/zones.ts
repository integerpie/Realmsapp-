import type { ZoneBiome } from '../types/atlas';

export const ZB_DEFAULT: ZoneBiome = { h: 0.03, a: 0.22, f: 0.42 };

/**
 * Ecological biome parameters (hilliness, aridity, forest cover) for all 101 Ethnosphere Atlas zones.
 * Preserves Realmap's original 38 zones and expands across Northern Europe, Eurasia, East/SE Asia, and the Americas.
 */
export const ZB: Record<string, ZoneBiome> = {
  // Africa & Madagascar
  M: { h: 0.04, a: 0.18, f: 0.48 }, // Maghreb & Mediterranean
  D: { h: 0.01, a: 0.98, f: 0.02 }, // Sahara
  L: { h: 0.01, a: 0.56, f: 0.22 }, // Sahel
  N: { h: 0.0, a: 0.38, f: 0.24 }, // Nile Valley
  G: { h: 0.02, a: 0.02, f: 0.88 }, // Guinea coast & forest
  C: { h: 0.03, a: 0.0, f: 0.94 }, // Congo Basin
  H: { h: 0.15, a: 0.36, f: 0.46 }, // Horn & Ethiopian Highlands
  R: { h: 0.08, a: 0.15, f: 0.76 }, // Rift Valley & Great Lakes
  Z: { h: 0.03, a: 0.2, f: 0.7 }, // Zambezi savanna
  K: { h: 0.04, a: 0.42, f: 0.38 }, // Southern Africa
  I: { h: 0.06, a: 0.12, f: 0.84 }, // Madagascar

  // South & Central Asia
  a: { h: 0.21, a: 0.62, f: 0.14 }, // Afghan-Baloch highlands
  p: { h: 0.02, a: 0.32, f: 0.3 }, // Indus-Punjab plains
  t: { h: 0.02, a: 0.76, f: 0.1 }, // Thar & Gujarat
  g: { h: 0.0, a: 0.14, f: 0.42 }, // Gangetic plains
  h: { h: 0.34, a: 0.52, f: 0.14 }, // Himalaya & Karakoram
  d: { h: 0.0, a: 0.05, f: 0.55 }, // Bengal delta
  e: { h: 0.11, a: 0.04, f: 0.92 }, // Northeast hills
  c: { h: 0.11, a: 0.34, f: 0.34 }, // Central plateau (Deccan)
  w: { h: 0.1, a: 0.05, f: 0.88 }, // Western Ghats & coast
  s: { h: 0.04, a: 0.34, f: 0.42 }, // Southern peninsula
  j: { h: 0.02, a: 0.1, f: 0.8 }, // Sri Lanka

  // Middle East, Caucasus & Central Asia
  q: { h: 0.07, a: 0.26, f: 0.3 }, // Levant & Anatolia
  u: { h: 0.02, a: 0.95, f: 0.02 }, // Arabian Peninsula
  v: { h: 0.0, a: 0.46, f: 0.14 }, // Mesopotamia
  i: { h: 0.16, a: 0.7, f: 0.1 }, // Iranian plateau
  k: { h: 0.05, a: 0.66, f: 0.07 }, // Central Asian oases & steppe
  y: { h: 0.25, a: 0.2, f: 0.52 }, // Caucasus

  // Europe & Northern Eurasia
  P: { h: 0.05, a: 0.3, f: 0.35 }, // Iberia
  T: { h: 0.06, a: 0.15, f: 0.45 }, // Italy & islands
  B: { h: 0.11, a: 0.15, f: 0.48 }, // Western Balkans
  A: { h: 0.07, a: 0.22, f: 0.34 }, // Greece, Aegean & Cyprus
  F: { h: 0.03, a: 0.1, f: 0.42 }, // France
  E: { h: 0.24, a: 0.05, f: 0.52 }, // Alps & Alpine foreland
  O: { h: 0.0, a: 0.05, f: 0.46 }, // North European Plain
  V: { h: 0.04, a: 0.04, f: 0.48 }, // British Isles
  S: { h: 0.08, a: 0.06, f: 0.74 }, // Scandinavia & the Baltic
  X: { h: 0.08, a: 0.05, f: 0.56 }, // Central uplands & Bohemia
  U: { h: 0.02, a: 0.1, f: 0.4 }, // Pannonian Basin & Carpathians
  Y: { h: 0.03, a: 0.12, f: 0.44 }, // Lower Danube & Moldavian Plateau
  E1: { h: 0.01, a: 0.1, f: 0.5 }, // Ukraine, Belarus & Eastern Plain
  r1: { h: 0.02, a: 0.12, f: 0.64 }, // European Russia, Volga & Urals
  r2: { h: 0.04, a: 0.35, f: 0.22 }, // Arctic Siberia & Chukotka
  r3: { h: 0.08, a: 0.16, f: 0.76 }, // Subarctic Siberia & Kamchatka
  r4: { h: 0.1, a: 0.18, f: 0.68 }, // Southern Siberia & Amur-Primorye

  // East & Inner Asia
  n1: { h: 0.01, a: 0.14, f: 0.38 }, // North China Plain
  n2: { h: 0.09, a: 0.38, f: 0.22 }, // Loess Plateau & Ordos
  n3: { h: 0.04, a: 0.14, f: 0.62 }, // Northeast China Plain (Manchuria)
  n4: { h: 0.04, a: 0.74, f: 0.05 }, // Inner Mongolian steppe & Gobi
  m1: { h: 0.06, a: 0.64, f: 0.08 }, // Mongolian steppe
  m2: { h: 0.18, a: 0.46, f: 0.28 }, // Altai & Khangai highlands
  c1: { h: 0.01, a: 0.04, f: 0.58 }, // Lower Yangtze & Jiangnan
  c2: { h: 0.03, a: 0.06, f: 0.62 }, // Middle Yangtze & Jianghan
  c3: { h: 0.12, a: 0.08, f: 0.66 }, // Sichuan Basin & Qinling
  c4: { h: 0.18, a: 0.12, f: 0.74 }, // Yunnan-Guizhou Plateau
  c5: { h: 0.09, a: 0.05, f: 0.76 }, // Southeast China coast & hills
  c6: { h: 0.04, a: 0.04, f: 0.72 }, // Pearl River Delta & Lingnan
  t1: { h: 0.38, a: 0.58, f: 0.06 }, // Tibetan Plateau
  t2: { h: 0.24, a: 0.52, f: 0.14 }, // Qinghai-Gansu highlands
  x1: { h: 0.08, a: 0.9, f: 0.03 }, // Tarim Basin & Taklamakan
  x2: { h: 0.12, a: 0.68, f: 0.1 }, // Dzungaria & Ili Valley
  jp: { h: 0.13, a: 0.05, f: 0.78 }, // Japanese Archipelago
  ry: { h: 0.04, a: 0.05, f: 0.72 }, // Ryukyu Islands
  tw: { h: 0.16, a: 0.06, f: 0.8 }, // Taiwan
  hn: { h: 0.06, a: 0.08, f: 0.78 }, // Hainan Island
  k1: { h: 0.09, a: 0.08, f: 0.68 }, // Korean Peninsula

  // Mainland & Maritime Southeast Asia
  b1: { h: 0.02, a: 0.12, f: 0.58 }, // Irrawaddy Basin & Lower Burma
  b2: { h: 0.14, a: 0.08, f: 0.84 }, // Shan Plateau & Kachin Hills
  b3: { h: 0.11, a: 0.06, f: 0.86 }, // Arakan & Tenasserim coast
  v1: { h: 0.01, a: 0.06, f: 0.56 }, // Red River Delta & Tonkin
  v2: { h: 0.09, a: 0.06, f: 0.78 }, // Annamite Coast & Central Vietnam
  v3: { h: 0.01, a: 0.06, f: 0.62 }, // Mekong delta & Cambodian plain
  v4: { h: 0.11, a: 0.08, f: 0.84 }, // Central Highlands
  l1: { h: 0.1, a: 0.08, f: 0.82 }, // Mekong Valley & Laos (plus Thailand Khorat)
  p1: { h: 0.09, a: 0.06, f: 0.8 }, // Luzon
  p2: { h: 0.06, a: 0.06, f: 0.78 }, // Visayas
  p3: { h: 0.08, a: 0.04, f: 0.86 }, // Mindanao & Sulu
  p4: { h: 0.07, a: 0.06, f: 0.82 }, // Palawan & Mindoro
  o1: { h: 0.08, a: 0.02, f: 0.9 }, // Sumatra & Bangka
  o2: { h: 0.09, a: 0.05, f: 0.74 }, // Java
  o3: { h: 0.05, a: 0.0, f: 0.95 }, // Borneo
  o4: { h: 0.11, a: 0.04, f: 0.88 }, // Sulawesi
  o5: { h: 0.07, a: 0.24, f: 0.54 }, // Lesser Sundas & Timor
  o6: { h: 0.07, a: 0.04, f: 0.86 }, // Maluku
  o7: { h: 0.14, a: 0.0, f: 0.94 }, // West New Guinea
  o8: { h: 0.08, a: 0.08, f: 0.74 }, // Bali & Lombok
  o9: { h: 0.16, a: 0.02, f: 0.92 }, // Papua New Guinea

  // Americas
  am1: { h: 0.06, a: 0.26, f: 0.45 }, // Arctic & Subarctic North America
  am2: { h: 0.04, a: 0.06, f: 0.74 }, // Eastern North America & Maritimes
  am3: { h: 0.01, a: 0.12, f: 0.62 }, // Southern United States & Gulf Coast
  am4: { h: 0.16, a: 0.42, f: 0.34 }, // Interior Plains, Rockies & Pacific West
  am5: { h: 0.14, a: 0.28, f: 0.48 }, // Mesoamerica & Mexican Highlands
  am6: { h: 0.05, a: 0.08, f: 0.74 }, // Caribbean Archipelago
  am7: { h: 0.18, a: 0.12, f: 0.76 }, // Northern Andes & Caribbean South America
  am8: { h: 0.32, a: 0.46, f: 0.16 }, // Central Andes & Altiplano
  am9: { h: 0.02, a: 0.02, f: 0.93 }, // Brazil & Amazon Basin
  am10: { h: 0.07, a: 0.34, f: 0.28 }, // Southern Cone (Rioplatense & Patagonia)
};

// Remaining mainland SE Asia / Malay / Siam codes if any appear in atlas
ZB['th'] = { h: 0.03, a: 0.08, f: 0.66 };
ZB['my'] = { h: 0.06, a: 0.02, f: 0.9 };
