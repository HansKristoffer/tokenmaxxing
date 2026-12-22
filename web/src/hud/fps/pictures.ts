import type { GunId } from "@tokenmaxxing/core/fps/guns.ts";
import { useEffect, useState } from "react";
import type { GunPictures } from "../../render3d/fps/gunpics.ts";

type Pictures = Record<GunId, GunPictures>;
let known: Pictures | null = null;

/** The guns' pictures, once the 3D code they are drawn by is in: null until then. */
export function useGunPictures(): Pictures | null {
  const [pictures, setPictures] = useState(known);
  useEffect(() => {
    if (known) return;
    let isHere = true;
    void import("../../render3d/fps/gunpics.ts").then(
      (m) => {
        known = m.gunPictures();
        if (isHere) setPictures(known);
      },
      () => {},
    );
    return () => {
      isHere = false;
    };
  }, []);
  return pictures;
}
