import { type KeyboardEvent, type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { hud, type Panel } from "../store.ts";
import { pins, useFolds } from "./calm.ts";

/** Enter and Space press the focused button. A pointer click leaves them to chat and jumping. */
export const hudButtons = {
  onKeyDown(e: KeyboardEvent) {
    if (e.target instanceof HTMLButtonElement && (e.key === "Enter" || e.key === " ")) e.stopPropagation();
  },
  onClick(e: MouseEvent) {
    if (e.detail > 0 && e.target instanceof Element) e.target.closest("button")?.blur();
  },
};

/** Shared by the stats pin and the card headings. */
function pinProps(pin: (typeof pins)[keyof typeof pins], isPinned: boolean) {
  return {
    "aria-pressed": isPinned,
    onClick: () => pin.set(!isPinned),
  };
}

/** A drawing pin: an outline until it holds something open. */
function Pin({ isPinned }: { isPinned: boolean }) {
  return (
    <svg className="hud-pin" viewBox="0 0 12 12" aria-hidden="true">
      <path
        fillRule="evenodd"
        d={`M3 1h6v2h-1v3h2v2h-3v4h-2v-4h-3v-2h2v-3h-1z${isPinned ? "" : "M5 3v3h2v-3z"}`}
      />
    </svg>
  );
}

/** Near the bottom of a scrolling stack, preview above the heading so it stays under the pointer. */
function preview(box: HTMLElement): void {
  const stack = box.closest(".crowded");
  if (!stack) return;
  const bounds = stack.getBoundingClientRect();
  const heading = box.getBoundingClientRect();
  const below = bounds.bottom - heading.bottom;
  const above = heading.top - bounds.top;
  const body = box.querySelector<HTMLElement>(".corner-body")!;
  const up = below < body.scrollHeight && above > below;
  box.toggleAttribute("data-above", up);
  box.style.setProperty("--preview-height", `${Math.max(0, up ? above : below)}px`);
}

/**
 * The boxes in the top-right corner, under one another. Once those that are pinned need more room than a calm HUD has
 * for them (its `max-height`), they are `crowded` and scroll as one; until then nothing cuts a preview off.
 */
export function Corner({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [isCrowded, setCrowded] = useState(false);
  const folds = useFolds();
  useEffect(() => {
    if (!folds) return;
    const corner = ref.current!;
    const measure = () => {
      // Not `scrollHeight`: that has a preview in it, which lies over the others and needs no room.
      const last = corner.lastElementChild as HTMLElement | null;
      const room = Number.parseFloat(getComputedStyle(corner).maxHeight);
      setCrowded(last !== null && last.offsetTop + last.offsetHeight > room);
    };
    const sizes = new ResizeObserver(measure);
    const watch = () => {
      sizes.disconnect();
      for (const box of [corner, ...corner.children]) sizes.observe(box);
    };
    // A box comes and goes with what it has to show.
    const boxes = new MutationObserver(watch);
    boxes.observe(corner, { childList: true });
    watch();
    return () => {
      sizes.disconnect();
      boxes.disconnect();
    };
  }, [folds]);
  // The newly pinned card may be what made the stack scroll.
  useEffect(() => {
    if (isCrowded)
      ref.current
        ?.querySelector("section.pinned:is(:hover, :focus-within)")
        ?.scrollIntoView({ block: "nearest" });
  }, [isCrowded]);
  return (
    <div ref={ref} className={folds && isCrowded ? "corner crowded" : "corner"} {...hudButtons}>
      {children}
    </div>
  );
}

/** In the calm HUD the heading pins the card and the full page has its own link. Live calls stay open. */
export function CornerCard({
  id,
  label,
  title,
  note,
  page,
  className,
  live = false,
  children,
}: {
  id: Exclude<keyof typeof pins, "strip">;
  label: string;
  title: string;
  /** At the end of its name: how many, how long. */
  note?: ReactNode;
  page?: { name: string; panel: Panel };
  className: string;
  live?: boolean;
  children: ReactNode;
}) {
  const isKept = pins[id].use();
  const folds = useFolds() && !live;
  const isPinned = folds && isKept;
  const openPage = page && (() => hud.set({ panel: page.panel }));
  const name = (
    <>
      {title}
      {openPage && !folds && " ›"}
      {note}
      {folds && <Pin isPinned={isPinned} />}
    </>
  );
  return (
    <section
      className={`panel ${className}${isPinned ? " pinned" : ""}`}
      aria-label={label}
      onPointerEnter={(e) => folds && !isPinned && preview(e.currentTarget)}
      onFocus={(e) => folds && !isPinned && preview(e.currentTarget)}
    >
      {folds ? (
        <button
          type="button"
          className="plaque"
          title={isPinned ? "Unpin" : "Pin open"}
          {...pinProps(pins[id], isPinned)}
        >
          {name}
        </button>
      ) : openPage ? (
        <button type="button" className="plaque" title={page.name} onClick={openPage}>
          {name}
        </button>
      ) : (
        <span className="plaque">{name}</span>
      )}
      <div className="corner-body">
        {children}
        {folds && openPage && (
          <button type="button" className="link corner-page" onClick={openPage}>
            {page.name} ›
          </button>
        )}
      </div>
    </section>
  );
}

/** Keep the extra controls visible without changing the existing stats buttons. */
export function StripPin({ isPinned }: { isPinned: boolean }) {
  return (
    <button
      type="button"
      className="icon extra"
      title={isPinned ? "Unpin stats" : "Pin stats"}
      aria-label="Pin stats"
      {...pinProps(pins.strip, isPinned)}
    >
      <Pin isPinned={isPinned} />
    </button>
  );
}
