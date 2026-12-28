import { useEffect, useRef } from "react";
import { characterFrame } from "../../art/characters.ts";
import { lookOf } from "../../game/world.ts";

/** Pixels of the sprite one's face is on, hair and shoulders with it. */
const SIDE = 12;
const FROM = [2, 1] as const;

/** Somebody's face, off their own sprite. */
export function Face({ userId, size = 28 }: { userId: number; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sprite = characterFrame(lookOf(userId), "down", "stand");
  useEffect(() => {
    const g = ref.current?.getContext("2d");
    if (!g) return;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, SIDE, SIDE);
    g.drawImage(sprite, ...FROM, SIDE, SIDE, 0, 0, SIDE, SIDE);
  }, [sprite]);
  return (
    <canvas ref={ref} width={SIDE} height={SIDE} className="face" style={{ width: size, height: size }} />
  );
}
