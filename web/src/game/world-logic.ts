import type { Frame } from "@tokenmaxxing/core/badges.ts";
import type { PinView } from "@tokenmaxxing/core/collection.ts";
import { COP_CHASE_MS, SIREN, TICKET_MARK } from "@tokenmaxxing/core/cop.ts";
import type { Edition } from "@tokenmaxxing/core/editions.ts";
import { compact } from "@tokenmaxxing/core/format.ts";
import { PICNIC_NOTICE } from "@tokenmaxxing/core/picnic.ts";
import type { Rarity } from "@tokenmaxxing/core/rarity.ts";
import type { CompanyInfo, Peek, PlayerState } from "@tokenmaxxing/core/world.ts";

/**
 * The pure parts of the world's events, for both renderers: what the server's state says about the cop, the
 * merchant, the name tags' chips and so on, with no three.js and no DOM so it can be tested
 * (`web/test/render3d-world.test.ts`).
 */

export interface CopState {
  /** The lights are going. */
  siren: boolean;
  /** The ticket is over his head: he stands and writes it. */
  writing: boolean;
}

/**
 * Reads the cop's lines: the client is only told what he says, so a pull-over line (`SIREN` first) means a
 * chase, until he writes the ticket (`TICKET_MARK`) or `COP_CHASE_MS` have passed since the line was heard.
 */
export class CopWatch {
  /** When the last pull-over line was heard, or 0 when there is none or the ticket is written. */
  private since = 0;
  private readonly out: CopState = { siren: false, writing: false };

  /** `line` is what is in his bubble right now ("" when nothing); `now` any monotonic ms. */
  read(line: string, now: number): CopState {
    const writing = line.startsWith(SIREN) && line.includes(TICKET_MARK);
    if (line.startsWith(SIREN) && !writing) this.since = now;
    if (writing) this.since = 0;
    this.out.writing = writing;
    this.out.siren = writing || (this.since > 0 && now - this.since < COP_CHASE_MS);
    return this.out;
  }
}

/** The colour of each good on the cart: an edition's rarity (four a week). */
const GOOD_COLOR: Record<Rarity, string> = {
  common: "#c9b6ff",
  uncommon: "#a5d977",
  rare: "#8fe3ff",
  epic: "#ff7ab6",
  legendary: "#f5d14a",
};
/** The colours that pad a short lineup, so the cart is never bare. */
const GOOD_FILL = ["#c9b6ff", "#f5d14a", "#8fe3ff", "#ff7ab6"];

/** One colour per good on the cart's four slots: the lineup's rarities first, then the padding. */
export function goodsColors(lineup: readonly Edition[]): string[] {
  const colors = lineup.map((e) => GOOD_COLOR[e.rarity ?? "common"]);
  return [...colors, ...GOOD_FILL.slice(colors.length)].slice(0, 4);
}

/** At most this many names show under a house's sign; the rest are a "+N". */
export const CHIPS_MAX = 4;
/** The icon in front of a name on a chip: asleep, or at a desk. */
const STATE_ICON = {
  idle: "",
  sit: "",
  away: "💤 ",
  working: "💻 ",
  playing: "",
  fps: "",
  drive: "🚗 ",
} as const satisfies Record<PlayerState, string>;

/** The chips of who is at home, under a house's sign: `💤 name Lv5`, one a person, and a "+N" for those past `CHIPS_MAX`. */
export function chipTexts(people: readonly Peek[]): string[] {
  const texts = people.slice(0, CHIPS_MAX).map((p) => `${STATE_ICON[p.state]}${p.name} Lv${p.level}`);
  if (people.length > CHIPS_MAX) texts.push(`+${people.length - CHIPS_MAX}`);
  return texts;
}

/** What a company's sign over its house says, and the Tavern's. */
export const companySign = (c: Pick<CompanyInfo, "name" | "todayTokens">): string =>
  `🏢 ${c.name} · ${compact(c.todayTokens)} today`;
export const TAVERN_SIGN = "🛏 The Tavern";

/** The offline players the Tavern only counts. */
export const asleepSign = (n: number): string => `💤 ${n} asleep`;

/** What the cart's sign says. */
export const CART_SIGN_HERE = "🛒 Traveling merchant · editions";
export const CART_SIGN_AWAY = "🛒 Back Thursday";

export const polseSign = (open: boolean): string => (open ? "🌭 Gratis pølser" : "🌭 Lukket · 11-14");

type SnailPhase = "queued" | "deploying" | "deployed";

const SNAIL_SIGN = {
  queued: "queued",
  deploying: "deploying...",
  deployed: "✓ deployed",
} as const satisfies Record<SnailPhase, string>;

export function snailSign(phase: SnailPhase): string {
  return SNAIL_SIGN[phase];
}

/**
 * The minute the build finishes, crossed while watching: the burst and the toast fire once. `last` and `now` are
 * minutes on the town clock. A gap of five minutes or more between two reads is not a crossing seen while watching.
 */
export function crossed(last: number | null, now: number, at: number): boolean {
  return last !== null && last < at && now >= at && now - last < 5;
}

/** Whether a notice is the picnic badge's (the server sends it the first time you sit on a blanket in an outage). */
export const isGrassNotice = (text: string | undefined): boolean => text === PICNIC_NOTICE;

/** The server's answer to a toss that landed (`toss` in `server/src/actors/world.ts`). */
export const tossLanded = (notice: string | undefined): boolean => !!notice && notice.startsWith("⛲ Plink");

interface TagChips {
  badges: { emoji: string; title: string; frame?: Frame }[];
  trophies: { emoji?: string; title: string }[];
}

/** A player's showcase pins as the name tag's chips: badges with their frame, trophies in gold. */
export function chipsOf(pins: readonly PinView[]): TagChips {
  const out: TagChips = { badges: [], trophies: [] };
  for (const p of pins) {
    if (p.kind === "badge") {
      out.badges.push({ emoji: p.emoji ?? "🏅", title: p.name, frame: p.frame ?? undefined });
    } else if (p.kind === "trophy") {
      out.trophies.push({ emoji: p.emoji ?? undefined, title: p.name });
    }
  }
  return out;
}

/** The least time between two requests. */
const SHOWCASE_EVERY_MS = 800;
/** How long an answer is kept, and how long a failure is left alone. */
const SHOWCASE_TTL_MS = 10 * 60_000;
const SHOWCASE_BACKOFF_MS = 60_000;
const SHOWCASE_MAX = 200;

/**
 * Other players' showcases, for their name tags: asked one at a time, a few a second at most, only for
 * people the renderer says are close, kept for a while. Bots have no card, so they are never asked.
 */
export class ShowcaseCache {
  private readonly known = new Map<number, { at: number; chips: TagChips; key: string }>();
  private readonly failed = new Map<number, number>();
  private busy = false;
  private lastAt = -Infinity;

  /** `fetch` asks the server for one player's pins. */
  constructor(private readonly fetch: (id: number) => Promise<readonly PinView[]>) {}

  /** What is known for `id` (null until the answer is in); `key` changes when it does. */
  get(id: number): { chips: TagChips; key: string } | null {
    return this.known.get(id) ?? null;
  }

  /**
   * Called every frame with someone who is close and has no fresh answer: starts a request when it is time
   * and returns its settling promise, or null when skipped.
   */
  want(id: number, now: number): Promise<void> | null {
    if (id <= 0 || this.busy || now - this.lastAt < SHOWCASE_EVERY_MS) return null;
    const entry = this.known.get(id);
    if (entry && now - entry.at < SHOWCASE_TTL_MS) return null;
    if (now - (this.failed.get(id) ?? -Infinity) < SHOWCASE_BACKOFF_MS) return null;

    this.busy = true;
    this.lastAt = now;
    return this.fetch(id)
      .then((pins) => {
        const chips = chipsOf(pins);
        if (this.known.size >= SHOWCASE_MAX) this.known.delete(this.known.keys().next().value!);
        this.known.set(id, { at: now, chips, key: pins.map((p) => `${p.id}:${p.frame ?? ""}`).join() });
      })
      .catch(() => {
        this.failed.set(id, now);
      })
      .finally(() => {
        this.busy = false;
      });
  }
}

/** The sign over the jukebox: the track, who put it on and the skip votes, or an invitation. */
export function jukeboxSign(
  now: { byName: string; votes: number; need: number } | null,
  track: string | null,
): string {
  if (!now || !track) return "🎵 Jukebox · pick a track";
  return `${track} · on by ${now.byName} · ⏭ ${now.votes}/${now.need}`;
}

/** How much the Tavern dims: blue at night, brown at dusk. */
export const tavernDim = (dark: number, dusk: number): number => Math.min(0.7, dark * 0.66 + dusk * 0.45);

/** Emoji bursts alive at once, from the tier's particle density (0 to 1): each is ten DOM nodes. */
export const burstCap = (density: number): number =>
  Math.max(2, Math.round(10 * Math.min(1, Math.max(0, density))));
