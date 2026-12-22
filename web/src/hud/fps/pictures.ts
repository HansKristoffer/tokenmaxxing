import type { GunId } from "@tokenmaxxing/core/fps/guns.ts";
import { useEffect, useState } from "react";
import type { GunPictures } from "../../render3d/fps/gunpics.ts";

type Pictures = Record<GunId, GunPictures>;
interface Known {
  guns: Pictures;
  skin: (index: number) => GunPictures | null;
}
let known: Known | null = null;

/** The drawing of guns, once the 3D code it is done by is in: null until then. */
function useKnown(): Known | null {
  const [now, setNow] = useState(known);
  useEffect(() => {
    if (known) return;
    let isHere = true;
    void import("../../render3d/fps/gunpics.ts").then(
      (m) => {
        known = { guns: m.gunPictures(), skin: m.skinPictures };
        if (isHere) setNow(known);
      },
      () => {},
    );
    return () => {
      isHere = false;
    };
  }, []);
  return now;
}

/** The guns' pictures, as they come. */
export const useGunPictures = (): Pictures | null => useKnown()?.guns ?? null;

/** A gun with the paint of skin `index` on it, or as it came for null. */
export function useGunPicture(id: GunId, skin: number | null | undefined): GunPictures | null {
  const k = useKnown();
  if (!k) return null;
  return (skin === null || skin === undefined ? null : k.skin(skin)) ?? k.guns[id];
}
