/**
 * Performance budgets, in hardware-independent counts. A room is built as the game builds it, in the sample world
 * of `headless.ts`, and counted on its own (no people or effects) after its stage's batching, freezing the people and
 * pets who stand about, and atlasing the small pictures: that is what
 * `web/test/perf-budget.test.ts` checks (Ultra draws what High does) and what `bun scripts/perf/counts.ts medium
 * --check` checks for Medium's plainer geometry. `triangles` is one pass over the room's smooth variant (the Voxel
 * style's blocks are fewer); `textureMB` is the room's canvas textures, uncompressed with mipmaps. Raise a number
 * only with a reason in the commit.
 */
interface RoomBudget {
  drawCalls: number;
  triangles: number;
  materials: number;
  textureMB: number;
}

type BudgetTier = "medium" | "high";

const room = (drawCalls: number, triangles: number, materials: number, textureMB: number): RoomBudget => ({
  drawCalls,
  triangles,
  materials,
  textureMB,
});

// The town is the sample's six companies, with the shop fronts, the Julemarked gate, the raid gate's boards and the
// game tables; the street's events beside it are budgeted apart. The company house is Pixel Forge's, with its desk
// fleet and a hallway of nine offices. The office's shelf is budgeted with most trophies earned, which is what the
// counts assume: a shelf of unearned trophies is flat dark boxes and costs less.
export const BUDGETS: Record<BudgetTier, Record<string, RoomBudget>> = {
  // Plain boxes and round things with fewer segments.
  medium: {
    // Three times the ground it was: the old town, the ring road, the harbour and two quarters (`old-town.ts`,
    // `district.ts`). It is the whole island at once; one sees a quarter to a half of it, and on the machine it was
    // measured on it draws as fast as the small town did. The ground is painted in several sheets, so that a road is
    // crisp from a car.
    town: room(810, 715_000, 222, 38.5),
    hq: room(232, 17_000, 86, 1),
    office: room(43, 10_800, 26, 1),
    inn: room(183, 35_000, 140, 2.5),
    upstairs: room(29, 3_500, 15, 1),
    basement: room(104, 24_000, 55, 1),
    dungeon: room(71, 42_500, 34, 1),
    "shop-furniture": room(245, 36_000, 180, 13),
    "shop-clothes": room(470, 126_000, 300, 8),
    "shop-barber": room(290, 76_000, 150, 2),
    "shop-pets": room(318, 362_000, 145, 2),
    "shop-natmarked": room(125, 30_500, 64, 1),
    "shop-market": room(58, 11_000, 22, 1),
    "shop-guns": room(120, 40_000, 64, 1),
    julemarked: room(50, 20_000, 16, 1),
  },
  // Chamfered boxes: High, and Ultra, which only differs in post and shadows.
  high: {
    // An island of leaves and grass (`foliage3d.ts`, `grass3d.ts`): some 3M of the triangles, all instanced, and
    // most of the extra draws, a patch of ground each so that what is off screen is not drawn. This counts every leaf on
    // the whole island, the woods round the town among them: zoomed out half the leaves and all the grass are left out,
    // zoomed in most patches are out of the picture, which shows no more than it did before there were woods (the
    // patches are smaller). The ground is a shader over tileable materials, not a picture.
    // The old town and the quarters are on top of that, a draw for each patch of houses and each thing that moves, and
    // the pictures are their signs, carvings and painted walls.
    town: room(1310, 4_250_000, 230, 21.5),
    hq: room(232, 41_000, 86, 1),
    office: room(43, 14_000, 26, 1),
    // Includes the request pile's board on the north wall (cork, four notes, a plank).
    inn: room(185, 61_500, 140, 2.5),
    upstairs: room(29, 9_000, 15, 1),
    basement: room(104, 50_000, 55, 1),
    dungeon: room(71, 69_000, 34, 1),
    "shop-furniture": room(245, 76_000, 180, 13),
    "shop-clothes": room(470, 142_000, 300, 8),
    "shop-barber": room(290, 90_000, 150, 2),
    "shop-pets": room(318, 387_000, 145, 2),
    "shop-natmarked": room(125, 45_000, 64, 1),
    "shop-market": room(58, 18_500, 22, 1),
    "shop-guns": room(120, 60_000, 64, 1),
    julemarked: room(50, 34_000, 16, 1),
  },
};

export const budgetFor = (roomId: string, tier: BudgetTier = "high"): RoomBudget => BUDGETS[tier][roomId]!;
