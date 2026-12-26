/** The world's colours. Warm, slightly desaturated, like the reference towns. */
export const C = {
  ink: "#2b2433",
  shadow: "rgba(20, 16, 28, 0.25)",
  white: "#fbf7ef",

  grass: "#86c35e",
  grassDark: "#6aa84a",
  grassLight: "#a5d977",
  path: "#e6cc98",
  pathDark: "#cfae73",
  pathLight: "#f1dfb6",
  plaza: "#d9d3c6",
  plazaDark: "#bcb3a3",
  plazaLight: "#ebe6dc",
  water: "#58a9e2",
  waterDark: "#3f89c9",
  waterLight: "#a8dcf7",
  foam: "#e4f5fd",

  leaf: "#4f9b3d",
  leafDark: "#3a7b2f",
  leafLight: "#72bf52",
  leafInk: "#2c5b28",
  trunk: "#80563a",
  trunkDark: "#5e3d28",

  wood: "#b57c4b",
  woodDark: "#8c5c36",
  woodLight: "#d49c67",
  floor: "#d2a06b",
  floorDark: "#b98855",
  floorLine: "#9e6f45",
  wall: "#f1e6d2",
  wallDark: "#dccbad",
  wallTop: "#5b4a44",
  wallTopLight: "#74625a",

  stone: "#aeaaa5",
  stoneDark: "#8a8682",
  stoneLight: "#cfccc7",
  metal: "#5d6470",
  metalLight: "#8a93a1",
  lamp: "#ffe28a",
  screen: "#8fe3ff",
  rug: "#c4544b",
  rugDark: "#9c3d37",
  rugLight: "#e0a15a",
  fabric: "#6d7fc4",
  fabricDark: "#52609b",
  pillow: "#f4efe4",
  flowerRed: "#e8584f",
  flowerYellow: "#f5d14a",
  flowerWhite: "#fbf7ef",
  roofRed: "#d9574a",
  roofRedDark: "#b0443a",

  // The roads, the old town's streets, the harbour and the beach.
  road: "#5d5b69",
  roadDark: "#51505d",
  roadLight: "#696776",
  roadPaint: "#e9e4d6",
  paving: "#cfc8ba",
  pavingDark: "#aca394",
  pavingLight: "#dfd9cd",
  cobble: "#c2b9aa",
  cobbleDark: "#a0968a",
  cobbleLight: "#d3cbbd",
  cobbleWarm: "#c8b6a0",
  slab: "#d8d1c3",
  plank: "#c08d5c",
  plankDark: "#8f633d",
  plankLight: "#d3a472",
  sand: "#ecd9a6",
  sandDark: "#dcc488",
  sandLight: "#f7e9c3",
  sandWet: "#cbb07c",
  sea: "#3a82b8",
  seaDark: "#2f73a8",
  seaLight: "#79bfdc",
  seaShoal: "#58abce",
  seaShallow: "#83cfd8",
  surf: "#eef7f6",
} as const;

export const SKINS = ["#f6d3b3", "#e9b38c", "#c68a5f", "#8d5a3c"];
export const HAIRS = ["#3b2a22", "#6b4226", "#c9853a", "#e8cf7a", "#2e2e3a", "#b2463d"];
/** Outfit colours: [main, shade]. */
export const OUTFITS: [string, string][] = [
  ["#e25d5d", "#b8443f"],
  ["#4f8fe0", "#3a6fb8"],
  ["#58b36a", "#3f8c50"],
  ["#f0b53c", "#c98e22"],
  ["#9b6fd6", "#7852ad"],
  ["#3c4454", "#262c38"],
  ["#f28bb2", "#cf6690"],
  ["#f2f0ea", "#cfcac0"],
  // From the shop: hacker hoodie, sharp suit, galaxy jacket, gold suit; then server-rack armour (level 20).
  ["#1f2a24", "#3ddc84"],
  ["#2c3142", "#1b1f2b"],
  ["#5b3fbf", "#e86bd8"],
  ["#e9b73d", "#b98a1f"],
  ["#5d6470", "#3ddc84"],
];
export const PANTS = [
  "#3d4a6b",
  "#2f3444",
  "#5b4a3c",
  "#3d4a6b",
  "#2f3444",
  "#6b6f7a",
  "#3d4a6b",
  "#2f3444",
  "#1a1f1c",
  "#1b1f2b",
  "#2a2150",
  "#8f6a17",
  "#3a3f4b",
];

/** `#rrggbb` as its channels. */
export const rgbOf = (h: string): [number, number, number] => {
  const n = Number.parseInt(h.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};

const hex2 = (v: number) => v.toString(16).padStart(2, "0");
/** Channels (0–255 each) as `#rrggbb`. */
export const hexOf = (r: number, g: number, b: number): string => `#${hex2(r)}${hex2(g)}${hex2(b)}`;

/** `#rrggbb` moved towards white (`f` > 0) or black (`f` < 0) by a fraction. */
export function shade(h: string, f: number): string {
  const to = f > 0 ? 255 : 0;
  const mix = (v: number) => Math.round(v + (to - v) * Math.abs(f));
  const [r, g, b] = rgbOf(h);

  return hexOf(mix(r), mix(g), mix(b));
}
