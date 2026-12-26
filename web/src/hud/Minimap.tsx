import type { GameMap } from "@tokenmaxxing/core/maps.ts";
import { mapOf } from "@tokenmaxxing/core/world.ts";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { C } from "../art/palette.ts";
import { viewHooks, zoom } from "../game/camera.ts";
import { fighterAt } from "../game/fighters.ts";
import { swapView, walkTo } from "../game/input.ts";
import { roomName, world } from "../game/world.ts";
import { graphics } from "../settings/graphics.ts";
import { hud, useHud } from "../store.ts";
import { roofsNow } from "./drive/roofs.ts";
import { townPicture } from "./drive/townmap.ts";

/** Widest the map may be, in CSS pixels; each tile of a room gets a whole number of pixels. */
const MAX_WIDTH = 200;
/** The town has more tiles than that: its picture (`drive/townmap.ts`) is drawn this many pixels to one, and shown smaller. */
const TOWN_PX = 4;
const RADAR_PX = 8;

const COLORS: Record<string, string> = {
  T: C.leafDark,
  "^": C.leaf,
  "~": C.water,
  ",": C.path,
  ":": C.plaza,
  F: C.waterLight,
  W: C.wallTop,
  _: C.floor,
  "=": C.rug,
  x: C.rugLight,
  R: C.rugLight,
  // The raid: its gate in town, and the dungeon's stone, dais, desks and torches.
  G: C.ink,
  q: "#2f2b3a",
  Z: "#5d5670",
  l: C.metalLight,
  r: C.metal,
  j: "#e9733d",
};

/** An office's wallpaper and floor by id (`decor.ts`): one colour for the whole tile, near the art's. */
const WALL_COLORS: Record<string, string> = {
  hygge: "#f5e3bd",
  nyhavn: "#d9a642",
  rundetaarn: "#a14d3b",
  jacobsen: "#9fb59a",
  tivoli: "#1f2a54",
};
const FLOOR_COLORS: Record<string, string> = {
  linoleum: "#7fa88a",
  parquet: "#6f4326",
  fiskebenet: "#dcc08e",
  checker: "#a9a7a6",
  bornholm: "#7c828c",
};

const bases = new WeakMap<GameMap, HTMLCanvasElement>();

/** The map's tiles, one block per tile, drawn once per map. */
function base(map: GameMap, scale: number): HTMLCanvasElement {
  const cached = bases.get(map);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = map.width * scale;
  canvas.height = map.height * scale;
  const g = canvas.getContext("2d")!;
  const wallColor = map.decor?.wall ? WALL_COLORS[map.decor.wall] : undefined;
  const floorColor = map.decor?.floor ? FLOOR_COLORS[map.decor.floor] : undefined;
  const colors: Record<string, string> = {
    ...COLORS,
    ...(wallColor && { W: wallColor }),
    ...(floorColor && { _: floorColor }),
  };
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const worldX = map.x0 + x;
      const worldY = map.y0 + y;
      const ch = map.at(worldX, worldY);

      // Only a wall's face has the wallpaper (the game's own rule); a wall whose tile below is wall, roof or
      // outside the map is its top, and stays plain.
      const below = map.at(worldX, worldY + 1);
      const isPlainWall = ch === "W" && ("WR".includes(below) || !map.contains(worldX, worldY + 1));
      g.fillStyle = (isPlainWall ? COLORS[ch] : colors[ch]) ?? C.woodDark;
      g.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  bases.set(map, canvas);
  return canvas;
}

/** The town from above, for the shooter's radar: `scale` pixels to a tile, houses and all. */
export const mapPicture = (map: GameMap): { picture: HTMLCanvasElement; scale: number } => ({
  picture: townPicture(map, roofsNow(map), RADAR_PX),
  scale: RADAR_PX,
});

/** The V on the screen, a key and a button both: between the town from above and walking behind yourself. */
export function ViewKey() {
  const follows = useHud((s) => s.followView);
  const title = follows ? "See the town from above (V)" : "Walk behind yourself, as in GTA (V)";
  return (
    <button
      type="button"
      className="view-key"
      aria-label={title}
      title={title}
      aria-pressed={follows}
      onClick={swapView}
    >
      <kbd>V</kbd>
      <span>{follows ? "From above" : "GTA mode"}</span>
    </button>
  );
}

/** Always in the bottom-right corner: the room you're in, everyone in it, and you. Click to walk there. */
export function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null);
  const room = useHud((s) => s.room);
  const myCompany = useHud((s) => s.me?.company?.id);
  useHud((s) => s.companies); // the town grows with them
  // Turning the view is the 3D renderer's.
  const turnable = useSyncExternalStore(graphics.subscribe, () => graphics.effective().renderer === "3d");
  const map = mapOf(room);
  const isTown = map.id === "town";
  const scale = isTown ? TOWN_PX : Math.max(1, Math.floor(MAX_WIDTH / map.width));

  // biome-ignore lint/correctness/useExhaustiveDependencies: the town's picture has my company's house in gold
  useEffect(() => {
    // What the last drawing showed: it's only drawn again when one of them changed.
    let drawn: { map: GameMap; companies: typeof world.companies; avatars: string } | null = null;
    const draw = () => {
      const g = ref.current?.getContext("2d");
      if (!g) return;
      // As it is now: a drop or a take makes the room a new map.
      const now = mapOf(room);
      const avatars = `${world.selfId}:${[...world.avatars.values()]
        .map((a) => {
          const { x, y } = fighterAt(a.info.id) ?? a;
          return `${a.info.id} ${Math.round(x)} ${Math.round(y)} ${a.info.online}`;
        })
        .join()}`;
      const unchanged =
        drawn?.map === now && drawn.companies === world.companies && drawn.avatars === avatars;
      if (unchanged) return;
      drawn = { map: now, companies: world.companies, avatars };
      g.drawImage(isTown ? townPicture(now, roofsNow(now), scale) : base(now, scale), 0, 0);
      for (const a of world.avatars.values()) {
        const me = a.info.id === world.selfId;
        const r = me ? scale * (isTown ? 2 : 1) + 2 : scale * (isTown ? 1.5 : 1);
        // In the shooter they are where the arena has them.
        const at = fighterAt(a.info.id) ?? a;
        const cx = (at.x - map.x0) * scale + scale / 2;
        const cy = (at.y - map.y0) * scale + scale / 2;
        g.fillStyle = me ? C.ink : C.white;
        g.fillRect(cx - r / 2 - 1, cy - r / 2 - 1, r + 2, r + 2);
        g.fillStyle = me ? C.flowerRed : a.info.online ? C.screen : C.stoneLight;
        g.fillRect(cx - r / 2, cy - r / 2, r, r);
      }
    };
    draw();
    // Five times a second keeps the dots moving; a redraw that changed nothing returns early.
    const id = setInterval(draw, 200);
    return () => clearInterval(id);
  }, [room, map, isTown, scale, myCompany]);

  return (
    <section className="panel minimap" aria-label="Map">
      <header className="box-head">
        <span className="plaque">{roomName(room)}</span>
        <span className="zoom">
          {isTown && (
            <button
              type="button"
              aria-label="The big map"
              title="The big map (M)"
              onClick={() => hud.set({ panel: { kind: "map" } })}
            >
              ⤢
            </button>
          )}
          {turnable && isTown && <ViewKey />}
          {turnable && (
            <>
              <button
                type="button"
                aria-label="Turn the view left"
                title="Turn the view left (Q)"
                onClick={() => viewHooks.rotate?.(-1)}
              >
                ⟲
              </button>
              <button
                type="button"
                aria-label="Turn the view right"
                title="Turn the view right (R)"
                onClick={() => viewHooks.rotate?.(1)}
              >
                ⟳
              </button>
            </>
          )}
          <button type="button" aria-label="Zoom out" title="Zoom out (−)" onClick={() => zoom(-1)}>
            −
          </button>
          <button type="button" aria-label="Zoom in" title="Zoom in (+)" onClick={() => zoom(1)}>
            +
          </button>
        </span>
      </header>
      <canvas
        ref={ref}
        width={map.width * scale}
        height={map.height * scale}
        className={isTown ? "town" : undefined}
        style={isTown ? { width: MAX_WIDTH } : undefined}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          // As a fraction of the canvas shown: CSS can draw it bigger or smaller than its pixels.
          const tileX = Math.floor(((e.clientX - rect.left) / rect.width) * map.width);
          const tileY = Math.floor(((e.clientY - rect.top) / rect.height) * map.height);
          walkTo(map.x0 + tileX, map.y0 + tileY);
        }}
      />
    </section>
  );
}
