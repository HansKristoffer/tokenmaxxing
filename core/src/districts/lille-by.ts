/**
 * Lille By: a small Danish village, on the block north of Fælledvej. See `district.ts` for how a quarter is made, and
 * `web/src/render3d/town/lilleby3d.ts` for what draws this one.
 *
 * Bygaden comes in from the ring road between the churchyard's dyke and the farm's gable, bends round the bystævne
 * (six stones round a young lime) and goes out in the south. North of the pond, gadekæret, stand the kro and the
 * baker's; past the baker's, through an arch, a lane runs down between the allotments of H/F Solvang and out again by
 * the football. The camera looks from the south-east: what is tall stands along the north and the west.
 */
import type { District, Thing } from "../district.ts";
import type { Stuff } from "../fps/solids.ts";

const FLOWERS = '"';
const HEDGE = "^";
const TREE = "T";
const PATH = ",";
const POND = "~";
const COBBLES = "▒";
/** The dyke round the churchyard: the town's own stone wall. */
const DYKE = "▦";

const lay = (ch: string, x0: number, y0: number, x1 = x0, y1 = y0): District["ground"][number] => ({
  ch,
  box: [x0, y0, x1, y1],
});

const thing = (
  id: string,
  name: string,
  [x, y, w, h]: readonly [x: number, y: number, w: number, h: number],
  high: number,
  stuff: Stuff,
  text: string,
  more: Pick<Thing, "is" | "use"> = {},
): Thing => ({ id: `lille-by.${id}`, name, x, y, w, h, high, stuff, text, ...more });

/** A use with a line for each of its ways. */
const use = (verb: string, ...says: string[]): Pick<Thing, "use"> => ({
  use: { verb, ways: says.length, says },
});
/** One that is left as it was left: the first line is how it stands to begin with. */
const left = (verb: string, ...says: string[]): Pick<Thing, "use"> => ({
  use: { verb, ways: says.length, says, stays: true },
});

const BENCH = "A place at the long table. You will be next to somebody's uncle.";
const STAKIT = "A white stakit. Painted every other summer, by whoever complained last.";
const GARDEN_FENCE = "A garden fence, 80 centimetres. The rules say so, and so does Kaj.";
const GATE = "The churchyard's gate. Please shut it after you: the hens.";
const TOWN_SIGN =
  "Lille By. Population: everybody knows. On the way out it is struck out in red, and that stings a little.";

export const LILLE_BY: District = {
  id: "lille-by",
  name: "Lille By",
  box: [48, -18, 72, 1],
  // The two ways in are for people.
  posts: [
    [48, -9],
    [48, -8],
    [48, -7],
    [60, 2],
    [61, 2],
    [62, 2],
  ],
  ground: [
    // The hem: a hedge all the way round, but for the ways in and the churchyard.
    lay(HEDGE, 48, -18, 72, -18),
    lay(HEDGE, 72, -18, 72, 1),
    lay(HEDGE, 48, 1, 59, 1),
    lay(HEDGE, 62, 1, 72, 1),
    lay(HEDGE, 48, -7, 48, 0),
    // The churchyard in its dyke.
    lay(DYKE, 48, -18, 57, -18),
    lay(DYKE, 48, -18, 48, -10),
    lay(DYKE, 57, -18, 57, -10),
    lay(DYKE, 48, -10, 57, -10),
    lay(PATH, 53, -13, 53, -10),
    lay(PATH, 49, -13, 56, -13),
    // Bygaden.
    lay(PATH, 48, -9, 54, -8),
    lay(PATH, 52, -7, 54, -6),
    lay(PATH, 53, -5, 56, -5),
    lay(PATH, 54, -4, 60, -4),
    lay(PATH, 58, -3, 61, -3),
    lay(PATH, 59, -2, 61, 0),
    lay(PATH, 60, 1, 61, 1),
    // The farmyard.
    lay(COBBLES, 52, -4, 53, -3),
    lay(COBBLES, 52, -2, 57, 0),
    lay(FLOWERS, 49, -7, 50, -7),
    // Before the kro and the baker's, and on down the lane between the gardens.
    lay(PATH, 58, -14, 71, -14),
    lay(PATH, 64, -13, 71, -13),
    lay(PATH, 71, -13, 71, -3),
    lay(PATH, 66, -3, 71, -3),
    lay(TREE, 58, -17),
    lay(HEDGE, 58, -16),
    lay(TREE, 58, -15),
    lay(FLOWERS, 66, -17, 66, -15),
    lay(FLOWERS, 71, -17, 71, -15),
    // Gadekæret, with a jetty out into it from the east.
    lay(POND, 61, -9, 64, -9),
    lay(POND, 60, -8, 64, -5),
    lay(POND, 61, -4, 63, -4),
    lay(PATH, 63, -8, 64, -8),
    lay(FLOWERS, 60, -9),
    lay(FLOWERS, 64, -4),
    // The gardens' hedges, and the gates in them.
    lay(HEDGE, 66, -12, 70, -12),
    lay(HEDGE, 66, -12, 66, -4),
    lay(HEDGE, 66, -8, 70, -8),
    lay(PATH, 70, -10),
    lay(PATH, 70, -6),
  ],
  things: [
    // The church.
    thing(
      "tower",
      "the church tower",
      [49, -17, 3, 3],
      6.4,
      "stone",
      "The church tower. The rope hangs inside the door, and the door is never locked.",
      use(
        "Ring the church bell",
        "Three strokes. Two more rounds of that and it is a bedeslag, and then somebody has to preach.",
      ),
    ),
    thing(
      "church",
      "the church",
      [52, -17, 5, 3],
      3.4,
      "stone",
      "The church. Whitewashed every spring since 1180. The longest running migration in the country.",
    ),
    thing(
      "porch",
      "the porch",
      [53, -14, 1, 1],
      1.6,
      "stone",
      "Våbenhuset, where you left your weapon before going in. Phones, these days.",
    ),
    thing(
      "graves-west",
      "the graves",
      [49, -12, 3, 2],
      0.35,
      "leaf",
      "Clipped box, raked gravel. Here lies Flash, 1996 to 2020. He needed an update.",
    ),
    thing(
      "graves-east",
      "the graves",
      [55, -12, 2, 2],
      0.35,
      "leaf",
      "The newest plot. Here lies a side project, loved by one.",
    ),
    thing("gate-west", "the churchyard gate", [52, -10, 1, 1], 1.5, "stone", GATE),
    thing("gate-east", "the churchyard gate", [54, -10, 1, 1], 1.5, "stone", GATE),
    // The green.
    thing(
      "lime",
      "the village lime",
      [57, -7, 1, 1],
      1.8,
      "wood",
      "The village lime. The old one came down on 3 December 1999, like everything else that night. This one is in beta.",
    ),
    ...(
      [
        [57, -9],
        [59, -8],
        [59, -6],
        [57, -5],
        [55, -6],
        [55, -8],
      ] as const
    ).map(([x, y], i) =>
      thing(
        `stone-${i + 1}`,
        "the meeting stone",
        [x, y, 1, 1],
        0.32,
        "stone",
        "The bystævne: a stone for every farm, and one meeting for all of them. The first daily, and they sat down.",
        { is: "seat" },
      ),
    ),
    thing(
      "flag",
      "the flagpole",
      [58, -10, 1, 1],
      0,
      "wood",
      "The flagpole. Dannebrog by day, vimplen by night.",
      left(
        "Hoist or lower Dannebrog",
        "Dannebrog is up. Down again by sunset. Nobody will say anything if you forget, but they will have seen it.",
        "Dannebrog is down, and it never touched the ground. Vimplen has the night shift.",
      ),
    ),
    thing(
      "bench-pond",
      "the bench",
      [60, -10, 2, 1],
      0.4,
      "wood",
      "The bench by the gadekær. A gift from Sparekassen, before it was merged.",
      { is: "seat" },
    ),
    thing(
      "feeder",
      "the duck feed",
      [65, -7, 1, 1],
      0.8,
      "wood",
      "Feed for the ducks. The sign says no bread.",
      use("Feed the ducks", "Oats. The sign says no bread. The ducks did not write the sign."),
    ),
    thing(
      "reunion",
      "Genforeningsstenen",
      [58, -13, 1, 1],
      1,
      "stone",
      "Genforeningsstenen, 1920. A merge, after a vote, and no conflicts since.",
    ),
    thing(
      "board",
      "the notice board",
      [59, -5, 1, 1],
      1.3,
      "wood",
      "Opslagstavlen. Banko on Thursday. Lost: one grey cat, answers to nothing. Found: one context window.",
    ),
    thing(
      "post",
      "the post box",
      [62, 0, 1, 1],
      1,
      "metal",
      "A red post box. It is emptied at 17.00, by nobody.",
      use(
        "Post a letter",
        "Posted. The last letter in Denmark was delivered in December 2025. Nobody has had the heart to tell the box.",
      ),
    ),
    thing(
      "bus",
      "the bus stop",
      [64, 1, 2, 1],
      1.6,
      "metal",
      "The bus stop. The bench is as good as new.",
      use(
        "Wait for the bus",
        "Rute 404. School days only, not in uge 7, not in uge 42. That was it, out on the motorway.",
      ),
    ),
    thing(
      "van",
      "the ice-cream van",
      [59, -1, 1, 2],
      1.4,
      "metal",
      "Hjem-AI. Vanilla, strawberry, and one that is still in preview.",
      use(
        "Ring the bell on Hjem-AI",
        "Hjem-AI is in your street. Every child in four parishes has dropped what it was doing.",
      ),
    ),
    // The kro and the baker's.
    thing(
      "kro",
      "the kro",
      [59, -17, 7, 3],
      3,
      "plaster",
      "Lille By Kro, by royal licence since 1734. Stegt flæsk on Wednesdays, ad libitum. No rate limit.",
    ),
    thing(
      "table",
      "the long table",
      [59, -12, 5, 1],
      0.55,
      "wood",
      "The long table, laid for more people than are coming.",
      use(
        "Skål!",
        "Skål! Look them in the eye, drink, look them in the eye again. Skip a step and it does not merge.",
        "Skål for the hosts! And now all nine verses, to a tune nobody can agree on.",
        "Skål! Somebody is on their feet with a speech. It has slides.",
      ),
    ),
    thing("bench-north", "the bench", [60, -13, 3, 1], 0.4, "wood", BENCH, { is: "seat" }),
    thing("bench-south", "the bench", [60, -11, 3, 1], 0.4, "wood", BENCH, { is: "seat" }),
    thing(
      "parasol",
      "the parasol",
      [65, -12, 1, 1],
      0,
      "wood",
      "A parasol from the brewery. Shade for four, at a table for ten.",
    ),
    thing(
      "baker",
      "the baker's",
      [67, -17, 4, 3],
      3,
      "stone",
      "The baker's. A kringle over the door and a queue number, even when you are alone.",
      { is: "pours" },
    ),
    thing(
      "bike",
      "the cargo bike",
      [66, -13, 1, 1],
      0.8,
      "metal",
      "A cargo bike. Two rye loaves, a child's helmet and no child.",
      use(
        "Ring the bike's bell",
        "Pling. Nobody uses it in earnest: a Dane overtakes in silence and is disappointed in you.",
      ),
    ),
    // The farm.
    thing(
      "farm",
      "the farmhouse",
      [49, -6, 3, 7],
      2.9,
      "plaster",
      "The farmhouse. Straw on the roof, straw in the walls, straw in the prompt.",
    ),
    thing(
      "stall",
      "the roadside stall",
      [52, -6, 1, 1],
      1.2,
      "wood",
      "A stall by the road. Whatever is in season, eggs, potatoes, and a tin for the money.",
      use(
        "Take a tray, leave a coin",
        "35 kr. in the tin, and the tray is yours. Nobody is watching. That is the whole security model.",
      ),
    ),
    thing(
      "dung",
      "the dung heap",
      [54, -2, 2, 1],
      0.5,
      "wood",
      "Møg, with a fork in it.",
      use(
        "Turn the dung",
        "Møg. In the old days its size said how rich the farmer was. Now that is token spend.",
        "That is landluft. People from Aarhus pay by the weekend for it.",
      ),
    ),
    thing(
      "tractor",
      "the little grey tractor",
      [53, 0, 2, 1],
      0.9,
      "metal",
      "The little grey. Every farm has one, and every farm has the only one that still runs.",
      use(
        "Start the little grey",
        "It started first time, as it has since 1949. No updates in between either.",
      ),
    ),
    thing(
      "coop",
      "the hen house",
      [56, -2, 2, 1],
      0.9,
      "wood",
      "The hen house. Fresh eggs, sometimes in production.",
      left(
        "Open or shut the hen house",
        "The hens are in. One of them is thinking about it.",
        "The hens are out. There were five. There are always five, until you count them.",
      ),
    ),
    thing("yard-fence-north", "the fence", [54, -3, 4, 1], 0.5, "wood", STAKIT),
    thing("yard-fence-east", "the fence", [58, -2, 1, 3], 0.5, "wood", STAKIT),
    // The football.
    thing(
      "goal",
      "the goal",
      [65, -2, 1, 2],
      0,
      "metal",
      "The goal. There used to be two. Ask the next village.",
      use(
        "Shoot!",
        "Goal! It counts. There is no VAR in serie 6.",
        "On the bar! They will talk about it in the clubhouse for years.",
        "Over the bar and through the glasshouse. Eight tomatoes this year, then. Kaj has been told.",
      ),
    ),
    // Haveforeningen Solvang.
    thing(
      "arch",
      "the arch",
      [71, -13, 1, 1],
      0,
      "wood",
      "H/F Solvang, founded 1932. Eleven pages of rules, and the hedge may be 1.80.",
      { is: "floor" },
    ),
    thing(
      "hut-1",
      "the garden hut",
      [67, -11, 2, 2],
      1.5,
      "wood",
      "“Lige til øllet”. Kaj has sat on the waiting list's committee for longer than anybody has been on the list.",
    ),
    // Both stand at the fence, for whoever comes by in the lane.
    thing(
      "radio",
      "Kaj's radio",
      [70, -11, 1, 1],
      0.6,
      "wood",
      "Kaj's radio. It gets one station, and that is on purpose.",
      left(
        "Turn P4 on or off",
        "P4 is off. You can hear the hedges grow. Kaj will be back at the top of the hour.",
        "P4 is on. There is a queue on the E45 at Aarhus S. There is always a queue on the E45 at Aarhus S.",
      ),
    ),
    thing(
      "gnome",
      "Kaj's gnome",
      [70, -9, 1, 1],
      0.7,
      "stone",
      "Kaj's gnome. It used to have a fishing rod. Now it has a laptop.",
      {
        use: {
          verb: "Move the gnome",
          // Where it turns up: the duck house, the kro's roof, the hen house, the ice-cream van.
          ways: 4,
          says: ["You moved the gnome. It will be under Eventuelt at the general meeting."],
        },
      },
    ),
    thing(
      "hut-2",
      "the garden hut",
      [67, -7, 2, 2],
      1.5,
      "wood",
      "“Villa Vov”. Somebody is meant to be working from here.",
    ),
    thing(
      "trampoline",
      "the trampoline",
      [68, -5, 2, 2],
      0,
      "metal",
      "The trampoline. It used to have a net. The net went east.",
      {
        is: "floor",
        ...use(
          "Hop!",
          "Hop! Last autumn it lived in three gardens. Now it is dug in, by order of the general meeting.",
        ),
      },
    ),
    thing(
      "glasshouse",
      "the glasshouse",
      [66, -2, 2, 2],
      1.4,
      "metal",
      "The glasshouse. Nine tomatoes a year, at about 200 kr. each.",
    ),
    thing(
      "beds",
      "the kitchen garden",
      [68, -1, 4, 2],
      0.3,
      "leaf",
      "New potatoes, rhubarb and dill. Pull requests welcome, if what you pull is weeds.",
    ),
    thing("fence-1", "the fence", [70, -7, 1, 1], 0.45, "wood", GARDEN_FENCE),
    thing("fence-2", "the fence", [70, -5, 1, 2], 0.45, "wood", GARDEN_FENCE),
    // The ways in.
    thing("sign-west", "the town sign", [51, -7, 1, 1], 0, "metal", TOWN_SIGN),
    thing("sign-south", "the town sign", [59, 1, 1, 1], 0, "metal", TOWN_SIGN),
  ],
};
