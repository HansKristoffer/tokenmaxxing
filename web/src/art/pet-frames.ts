/** A pet's two frames: a standing one and a hop. It imports nothing, so every file of pet art can use it. */

const BLANK = "............";

/**
 * The hop: the standing frame one row up, its top row dropped. The feet (its bottom row unless `feet` says
 * otherwise) are redrawn on row 8, the row they land on.
 */
export function hop(standing: string[], feet = standing[9]!): string[] {
  const rows = [...standing.slice(1), BLANK];
  rows[8] = feet;
  return rows;
}

/** Both frames of a pet whose hop only moves its feet. */
export const hopping = (standing: string[], feet?: string): [string[], string[]] => [
  standing,
  hop(standing, feet),
];
