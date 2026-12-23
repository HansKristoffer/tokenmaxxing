/** A car's picture for the garage: its own 3D model where there is one to be had, else as pixel art (`flatcar.ts`). */
import type { CarModel } from "@tokenmaxxing/core/cars.ts";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { CarStage } from "../../render3d/drive/carpics.ts";
import { graphics, prefersReducedMotion } from "../../settings/graphics.ts";
import { Pixels } from "../ui.tsx";
import { flatCar } from "./flatcar.ts";

type Pictures = typeof import("../../render3d/drive/carpics.ts");
let pictures: Promise<Pictures> | null = null;
/** The 3D pictures, loaded once and only where there is 3D. */
const loadPictures = (): Promise<Pictures> => (pictures ??= import("../../render3d/drive/carpics.ts"));

const MAX_RATIO = 2;
const ratio = (): number => Math.min(MAX_RATIO, Math.max(1, window.devicePixelRatio || 1));
const useIs3d = (): boolean => useSyncExternalStore(graphics.subscribe, () => graphics.tier() !== "low");

/** The flat one, as big as fits in whole pixels. */
function Flat({
  model,
  paint,
  width,
  height,
  isAbove,
}: {
  model: CarModel;
  paint: number;
  width: number;
  height: number;
  isAbove?: boolean;
}) {
  const sprite = flatCar(model, paint, isAbove);
  const scale = Math.max(1, Math.floor(Math.min(width / sprite.width, height / sprite.height)));
  return (
    <Pixels
      sprite={sprite}
      width={width}
      height={height}
      scale={scale}
      stand={!isAbove}
      className="car-flat"
    />
  );
}

/** One car, `width` by `height` CSS pixels; with `perTile`, from above with so many pixels to a tile. */
export function CarPicture({
  model,
  paint,
  width,
  height,
  perTile,
}: {
  model: CarModel;
  paint: number;
  width: number;
  height: number;
  perTile?: number;
}) {
  const is3d = useIs3d();
  const ref = useRef<HTMLCanvasElement>(null);
  const key = `${model.id}:${paint}:${width}x${height}:${perTile ?? ""}`;
  const [drawn, setDrawn] = useState<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  useEffect(() => {
    if (!is3d) return;
    let isHere = true;
    let cancel = () => {};
    void loadPictures().then(
      (m) => {
        if (!isHere || !m.picturesAvailable()) return;
        const k = ratio();
        const [w, h] = [Math.round(width * k), Math.round(height * k)];
        const asked = m.requestCar({
          model: model.id,
          paint,
          width: w,
          height: h,
          ...(perTile && { perTile: perTile * k }),
        });
        cancel = asked.cancel;
        void asked.promise.then(
          (canvas) => isHere && setDrawn({ key, canvas }),
          () => {},
        );
      },
      () => {},
    );
    return () => {
      isHere = false;
      cancel();
    };
  }, [is3d, key, model, paint, width, height, perTile]);
  // The last picture stays up while the next paint's is drawn; another car's doesn't.
  const shown = is3d && drawn?.key.startsWith(`${model.id}:`) ? drawn.canvas : null;
  useEffect(() => {
    const c = ref.current;
    if (!c || !shown) return;
    c.width = shown.width;
    c.height = shown.height;
    c.getContext("2d")?.drawImage(shown, 0, 0);
  }, [shown]);
  return (
    <span className="car-picture" style={{ width, height }} aria-hidden="true">
      {!shown && (
        <Flat model={model} paint={paint} width={width} height={height} isAbove={perTile !== undefined} />
      )}
      <canvas ref={ref} hidden={!shown} style={{ width, height }} />
    </span>
  );
}

/**
 * The car on its turntable: drag to turn it, or watch. `isNew`: it stands under a sheet that comes off, and
 * `onUnveiled` when it has (at once where there is no 3D, or less motion is asked for).
 */
export function Turntable({
  model,
  paint,
  isNew,
  onUnveiled,
}: {
  model: CarModel;
  paint: number;
  isNew: boolean;
  onUnveiled: () => void;
}) {
  const is3d = useIs3d();
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState<CarStage | null>(null);
  const [isFlat, setFlat] = useState(!is3d);
  const unveiled = useRef(onUnveiled);
  unveiled.current = onUnveiled;

  useEffect(() => {
    if (!is3d) return setFlat(true);
    let made: CarStage | null = null;
    let isHere = true;
    void loadPictures().then(
      (m) => {
        const out = canvas.current;
        if (!isHere || !out) return;
        if (!m.picturesAvailable()) return setFlat(true);
        made = new m.CarStage(out);
        made.calm = prefersReducedMotion() || graphics.effective().reduceMotion;
        setFlat(false);
        setStage(made);
      },
      () => isHere && setFlat(true),
    );
    return () => {
      isHere = false;
      made?.dispose();
      setStage(null);
    };
  }, [is3d]);

  useEffect(() => stage?.show(model.id, paint), [stage, model, paint]);
  useEffect(() => {
    if (!isNew) return;
    if (isFlat) return unveiled.current();
    stage?.unveil(() => unveiled.current());
  }, [isNew, stage, isFlat]);
  // Any key, and the sheet is off.
  useEffect(() => {
    if (!isNew || !stage) return;
    const skip = (e: KeyboardEvent) => {
      if (e.key !== "Escape") stage.skip();
    };
    window.addEventListener("keydown", skip);
    return () => window.removeEventListener("keydown", skip);
  }, [isNew, stage]);

  useEffect(() => {
    if (!stage) return;
    let raf = requestAnimationFrame(function draw(now) {
      raf = requestAnimationFrame(draw);
      const box = frame.current;
      const k = ratio();
      if (box && box.clientWidth > 0)
        stage.frame(now, Math.round(box.clientWidth * k), Math.round(box.clientHeight * k));
    });
    return () => cancelAnimationFrame(raf);
  }, [stage]);

  return (
    <div
      ref={frame}
      className="turntable"
      onPointerDown={(e) => {
        if (stage) e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (stage && e.currentTarget.hasPointerCapture(e.pointerId)) stage.spin(e.movementX);
      }}
    >
      {isFlat ? (
        <span className="turntable-flat">
          <Flat model={model} paint={paint} width={360} height={170} />
        </span>
      ) : (
        <canvas ref={canvas} />
      )}
    </div>
  );
}
