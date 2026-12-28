import { thingById } from "@tokenmaxxing/core/district.ts";
import { useEffect, useState } from "react";
import { onThing, playWay } from "../game/things.ts";
import { useHud } from "../store.ts";
import { useFresh } from "./ui.tsx";

const LINE_MS = 6_000;
/** A key stays down this long after somebody struck it. */
const STRUCK_MS = 160;

/**
 * The keys of the thing I stand at: an instrument's notes, a kite's three kites. A tap plays one, and so does its digit
 * (`thingDigit`); a key goes down whoever strikes it. What was said of the first note stands over them for a while.
 */
export function ThingKeys() {
  const id = useHud((s) => s.thingKeys);
  const isBusy = useHud((s) => s.dialog !== null || s.panel !== null);
  const keys = id === null ? undefined : thingById(id)?.use?.keys;
  // Another instrument starts with all its keys up.
  return id === null || !keys || isBusy ? null : <Keys key={id} id={id} keys={keys} />;
}

function Keys({ id, keys }: { id: string; keys: readonly string[] }) {
  const line = useHud((s) => s.thingLine);
  const isFresh = useFresh(line?.at, LINE_MS);
  const [struck, setStruck] = useState<{ way: number } | null>(null);
  useEffect(() => onThing(id, (way, _who, isReplay) => !isReplay && setStruck({ way })), [id]);
  useEffect(() => {
    if (!struck) return;
    const up = setTimeout(() => setStruck(null), STRUCK_MS);
    return () => clearTimeout(up);
  }, [struck]);
  return (
    <div className="thing-keys" role="toolbar" aria-label={thingById(id)!.use!.verb}>
      {line && isFresh && (
        <div className="panel line" role="status">
          {line.text}
        </div>
      )}
      <div className="row">
        {keys.map((name, way) => (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: an instrument's keys are in their order for good
            key={way}
            type="button"
            className={struck?.way === way ? "struck" : undefined}
            // On the way down: a note comes with the finger, not after it.
            onPointerDown={(e) => {
              if (e.button === 0) playWay(way);
            }}
            // A click with nothing before it is the keyboard's.
            onClick={(e) => {
              if (e.detail === 0) playWay(way);
              e.currentTarget.blur();
            }}
          >
            <kbd>{(way + 1) % 10}</kbd>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
