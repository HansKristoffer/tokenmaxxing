/**
 * What each finish does with each part of the gun it is made for: a palette (`coats`) and, a box at a time, what is painted
 * on it from the side, from above and from either end (`decorate`). A finish is a layout of that one gun: which part is the
 * frame, which is a panel, where the light is. Numbers are texels of the piece in hand, and where a part sits on the gun
 * (`Part`) is in thousandths of a tile, as `guns3d.ts` has it.
 */
import type { FinishId } from "@tokenmaxxing/core/skins.ts";
import {
  BLADE,
  BRASS,
  DOT,
  EDGE,
  GLASS,
  GLOW,
  GREEN_DARK,
  INK,
  KEEN,
  RED,
  RED_DARK,
  RUBBER,
  SAND,
  SAND_DARK,
  STEEL,
  STEEL_LIGHT,
  WOOD,
  WOOD_DARK,
} from "./metals.ts";

export type View = "side" | "top" | "front" | "back";
export interface Part {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  metal: string;
  group: "body" | "bolt" | "mag";
  fitting?: "light" | "frame";
}

/** `motion` is GLSL for how bright its light is, from `uFinishTime` and where on the gun it is (`vColor`, tiles). */
function palette(frame: string, shell: string, trim: string, signal: string, glow = false, motion?: string) {
  return { frame, shell, trim, signal, glow, motion };
}
export const coats: Record<FinishId, ReturnType<typeof palette>> = {
  light: palette("#303c51", "#f4f4ed", "#abbcca", "#317df6"),
  beige: palette("#564b42", "#ddcca9", "#a99575", "#ff7123"),
  draft: palette("#47323d", "#df8988", "#9f5254", "#ffe4ba"),
  sleep: palette("#333153", "#aba3de", "#686498", "#fdf4d5"),
  dark: palette("#101321", "#353847", "#606277", "#ac85ff"),
  queue: palette("#252339", "#ffb729", "#bd591d", "#fff1ac"),
  copper: palette("#30242b", "#cc7443", "#914527", "#ffcf7e"),
  diff: palette("#182534", "#cb4556", "#006f56", "#83ffb4"),
  hotfix: palette("#241f32", "#ef493b", "#9a253c", "#ffd159"),
  freeze: palette("#183149", "#b6e4ec", "#347493", "#ffffff"),
  trace: palette("#241c33", "#ee7440", "#94414a", "#ffe196"),
  build: palette("#142433", "#def3db", "#287659", "#78ef6d"),
  cache: palette("#181630", "#9563ff", "#463c9a", "#62fbfe"),
  batch: palette("#162746", "#eee7d7", "#486794", "#ef413b"),
  review: palette("#172823", "#23826a", "#85b59d", "#d3ff72"),
  frost: palette("#19233b", "#9bcef0", "#395f8c", "#a7ffff", true),
  merge: palette("#27132c", "#ff4060", "#178fce", "#37dfff", true),
  window: palette("#10182e", "#48517c", "#182d5c", "#59e9ff", true),
  prompt: palette("#181322", "#572653", "#bc499a", "#ff69cb", true),
  pipe: palette("#24202b", "#d96928", "#884128", "#ffb92f", true),
  load: palette("#301628", "#9e1634", "#601738", "#ff453b", true),
  invoice: palette(
    "#24191c",
    "#e7ae4c",
    "#945125",
    "#ffdf78",
    true,
    "0.26 + 2.2 * smoothstep(0.65,1.0,sin(55.0*(vColor.z-vColor.y)-uFinishTime*3.4))",
  ),
  fall: palette(
    "#061714",
    "#12634c",
    "#244039",
    "#57ff92",
    true,
    "0.48 + 1.15 * smoothstep(-0.2,0.8,sin(vColor.y*215.0+floor(vColor.z*120.0)*7.0+uFinishTime*5.0))",
  ),
  cop: palette(
    "#10182f",
    "#eceff4",
    "#234386",
    "#258bff",
    true,
    "0.65 + 0.6*sin(uFinishTime*5.0+vColor.z*48.0)",
  ),
  aurora: palette(
    "#11142c",
    "#47428a",
    "#292951",
    "#43ffbb",
    true,
    "0.72 + 0.62*sin(vColor.z*37.0-uFinishTime*2.7+vColor.y*60.0)",
  ),
  heat: palette(
    "#21121c",
    "#852637",
    "#4d1f24",
    "#ff6617",
    true,
    "0.85 + 0.7*sin(67.0*(vColor.z-vColor.y)-uFinishTime*4.0)",
  ),
  split: palette(
    "#241337",
    "#e6dcff",
    "#873de5",
    "#ff51cc",
    true,
    "0.75 + 0.7*sin(53.0*vColor.z+sign(vColor.y)*uFinishTime*3.4)",
  ),
};
type Pen = CanvasRenderingContext2D;
export function decorate(id: FinishId, p: Part, view: View, w: number, h: number, g: Pen, e: Pen) {
  const { frame: f, shell: s, trim: t, signal: a, glow } = coats[id];
  const { metal: m, z, y, d, group } = p;
  const trims: Record<string, string> = {
    [INK]: f,
    [RUBBER]: t,
    [EDGE]: s,
    [BRASS]: a,
    [GLASS]: a,
    [GLOW]: a,
    [DOT]: a,
    [RED]: a,
    [RED_DARK]: t,
    [SAND_DARK]: t,
    [WOOD_DARK]: f,
    [GREEN_DARK]: t,
  };
  const top = view === "top",
    side = view === "side",
    end = !top && !side;
  const mid = h >> 1;
  const box = (c: string, x = 0, b = 0, l = w, r = h, lit = false) => {
    if (l <= 0 || r <= 0) return;
    g.fillStyle = c;
    g.fillRect(x, b, l, r);
    // Erase the previous layer's light as well as its colour.
    if (glow) {
      if (lit) {
        e.fillStyle = c;
        e.fillRect(x, b, l, r);
      } else e.clearRect(x, b, l, r);
    }
  };
  const light = (x = 0, b = 0, l = w, r = h, c = a) => box(c, x, b, l, r, true);
  const panel = (c: string, inset = 2) => {
    box(f);
    box(c, inset, inset, w - inset * 2, h - inset * 2);
  };
  const rail = (c: string, width = 2) => {
    box(c, 0, mid - (width >> 1), w, width, true);
  };
  const slots = (n: number, x: number, b: number, l: number, r: number, c: string) => {
    for (let i = 0; i < n; i++)
      light(x + Math.floor((i * l) / n), b, Math.max(1, Math.floor(l / n) - 2), r, c);
  };
  const cap = (c: string) => {
    box(c, w - 5, 0, 5, h);
    box(f, w - 7, 0, 2, h);
  };
  const screw = (x: number, b: number) => {
    box(f, x, b, 3, 3);
    box(s, x + 1, b + 1, 1, 1);
  };
  box(trims[m] ?? s);
  if (p.fitting) {
    if (p.fitting === "frame") return box(f);
    if (id === "cop") {
      light(0, 0, w >> 1, h, "#ff2537");
      light(w >> 1, 0, w, h);
      return;
    }
    if (id === "build" && group === "mag") {
      box(f);
      for (let i = 0; i < 4; i++) light(1, 2 + 5 * i, w - 2, 3);
      return;
    }
    if (id === "aurora" && group === "body")
      return light(0, 0, w, h, z < 175 ? "#7153ff" : z < 220 ? "#20bfff" : a);
    return light();
  }
  if (m === DOT || m === GLOW) return light();
  if (m === GLASS) {
    panel(f, 1);
    if (id === "window") {
      box("#103a59", 2, 2, w - 4, h - 4);
      light(2, 2, 2, h - 4);
      light(w - 4, 2, 2, h - 4);
      light(5, mid, 2, 1);
    } else {
      box(id === "sleep" ? "#836ab1" : "#a44128", 1, 1, w - 2, h - 2);
      box(a, 2, 2, w - 5, 2);
    }
    return;
  }
  if (m === BRASS) return light();
  if (id === "frost" || id === "invoice" || id === "heat") {
    // Distance around the claw, independent of how each short bevel was turned.
    const k = Math.atan2(z - 65, y + 65);
    if (m === EDGE) {
      box(id === "invoice" ? s : t);
      if (id === "heat" && y < 4) light(0, 0, w, 2);
      if (id === "frost") rail(a, 1);
      return;
    }
    if (m === RUBBER) return box(id === "frost" ? t : f);
    if (m === INK) return box(id === "invoice" ? t : s);
    if (m === KEEN) return light();
    if (m === BLADE) {
      if (id === "invoice") {
        box(s);
        if (side) {
          box(f, 0, 2, w, h - 4);
          light(0, 3, w, 2);
          if (k < 0.7) box(t, 2, 5, 1, h - 8);
        } else light();
      }
      if (id === "frost") {
        box(k > 1.3 ? a : s);
        if (side) {
          box(t, 0, 0, w, Math.floor(h * 0.42));
          light(0, Math.floor(h * 0.42), w, 2);
        } else box(f);
      }
      if (id === "heat") {
        box(f);
        if (side) {
          box(t, 0, mid, w, h);
          box(s, 0, h - 5, w, 5);
          light(0, h - 3, w, 3, k > 1.45 ? "#ffdb62" : a);
        } else if (top) box(s);
      }
    }
    return;
  }
  if (id === "merge" || id === "fall" || id === "split") {
    const branch = y > 0;
    if (m === STEEL) {
      box(id === "fall" ? f : branch ? s : t);
      if (side) {
        box(f, 1, 1, w - 2, h - 2);
        if (id === "split") light(3, branch ? 1 : h - 2, w - 6, 1, branch ? a : "#762cff");
      }
      return;
    }
    if (m === INK) return id === "fall" ? light(0, 0, w, h, z > 0 ? a : t) : box(branch ? t : s);
    if (m === EDGE || m === STEEL_LIGHT) {
      if (m === EDGE && d > 60) return light(0, 0, w, h, id === "split" ? f : id === "merge" ? s : a);
      return box(m === EDGE ? s : f);
    }
    if (m === KEEN) return light(0, 0, w, h, id === "merge" ? "#ff294f" : a);
    if (m === BLADE) {
      box(id === "split" ? (d < 30 ? f : s) : f);
      if (side && w > 12) {
        if (id === "fall") {
          for (let x = 2; x < w - 2; x += 4)
            for (let b = 1; b < h - 1; b += 3)
              if ((x * 13 + b * 7) % 11 > 3) light(x, b, 2, 2, (x + b) % 3 ? a : "#1db958");
        } else
          for (let x = 0; x < w; x++) {
            const gap = Math.floor(((w - x) * 4) / w);
            light(x, mid - gap - 1, 1, 2, id === "merge" ? "#ff2445" : "#7725ff");
            light(x, mid + gap, 1, 2);
          }
      } else if (top) rail(a, 1);
    }
    return;
  }
  if (id === "draft" || id === "diff" || id === "review") {
    if (m === RUBBER) {
      box(id === "draft" ? t : f);
      if (side && id === "draft") {
        box(s, 3, 3, w - 6, h - 6);
        screw(w - 8, mid - 1);
      }
      return;
    }
    if (m === INK) return box(id === "diff" ? s : t);
    if (m === EDGE) return box(id === "draft" ? f : a);
    if (m === KEEN) return box(a);
    if (m === BLADE) {
      box(id === "diff" ? t : s);
      if (side && d > 50) {
        if (id === "draft") {
          box(t, 0, h - 4, w, 4);
          box(a, 1, 1, 12, 2);
        }
        if (id === "diff") {
          box(f, 0, 0, w, 4);
          box(a, 0, h - 3, w, 3);
          box(a, 26, 6, 9, 2);
          box(a, 29, 3, 2, 8);
        }
        if (id === "review")
          for (let x = 0; x < w; x++) {
            const b = Math.floor(x * 0.18);
            box(f, x, b, 1, 5);
            box(a, x, b + 4, 1, 1);
          }
      }
    } else {
      box(id === "draft" ? t : f);
      if (id === "review") box(a, 2, 1, 9, 1);
    }
    return;
  }
  if (id === "light" || id === "hotfix" || id === "prompt") {
    if (group === "mag") return box(a);
    if (m === RUBBER) {
      box(f);
      if (side) {
        box(t, 3, 4, w - 6, h - 8);
        if (id === "light") box(s, 3, 5, w - 6, 3);
        if (id === "hotfix") {
          box(s, 4, 7, 3, h - 14);
          screw(9, h - 9);
        }
        if (id === "prompt") {
          box(s, 4, 6, w - 8, h - 12);
          slots(3, 5, h - 12, w - 8, 5, a);
        }
      }
      return;
    }
    if (group !== "bolt") return box(m === INK ? f : t);
    if (m === INK) return box(d === 4 && z < 0 ? t : f);
    if (m === EDGE) return box(f);
    if (end) {
      panel(f, 1);
      if (view === "back") {
        if (id === "prompt") {
          light(3, 5, 5, 2);
          light(9, 4, 2, 6);
        } else if (id === "hotfix") {
          box(s, 2, 2, w - 4, h - 4);
          box(f, 4, 3, w - 8, h - 6);
          box(a, 5, 4, 2, h - 8);
        } else box(a, 3, mid, w - 6, 2);
      }
      return;
    }
    if (id === "light") {
      box(s);
      box(a, 0, top ? mid : h - 3, w, 2);
      cap(t);
    }
    if (id === "hotfix") {
      box(s);
      box(f, 0, 0, 23, h);
      box(a, 20, 0, 3, h);
      box(t, 45, 0, 17, h);
      if (top) {
        slots(4, 46, 3, 16, h - 6, f);
        screw(27, mid);
      }
    }
    if (id === "prompt") {
      panel(t, 1);
      box(f, 3, 3, w - 6, h - 6);
      if (top) {
        light(10, 4, 14, 2);
        light(10, 8, 7, 2);
        light(27, 4, 3, 6);
      } else rail(a);
    }
    return;
  }
  if (id === "copper" || id === "batch" || id === "load") {
    if (group === "mag") {
      box(id === "batch" ? t : f);
      if (end) {
        panel(t);
        box(f, 4, 4, w - 8, h - 8);
        light((w >> 1) - 2, mid - 2, 4, 4);
      } else if (id === "copper") {
        box(t, 3, 0, w - 6, h);
        slots(3, 4, 2, w - 6, h - 4, s);
      } else if (id === "batch") {
        box(s, 2, 0, 3, h);
        slots(6, 7, mid - 3, 13, 6, a);
      } else {
        panel(t, 2);
        rail(a, 3);
      }
      return;
    }
    if (m === WOOD) {
      box(f);
      if (side) {
        box(t, 3, 3, w - 6, h - 6);
        screw(7, h - 10);
      }
      return;
    }
    if (m === STEEL) {
      box(id === "copper" ? a : id === "batch" ? s : t);
      if (end && id === "load") light(1, 1, w - 2, h - 2);
      return;
    }
    if (m === EDGE && z < 60 && end) {
      panel(id === "copper" ? t : id === "batch" ? s : f, 1);
      if (id === "load") slots(2, 2, 2, w - 2, h - 4, a);
      if (id === "batch") box(a, 2, mid - 3, w - 4, 5);
      return;
    }
    if (m === EDGE && z > 60) {
      box(s);
      if (id === "batch") {
        box(t, 0, 0, 17, h);
        box(a, 17, 0, 4, h);
        cap(f);
      }
      if (id === "load") {
        box(f);
        if (!end) {
          slots(5, 6, 2, w - 16, h - 4, a);
          cap(s);
        }
      }
      return;
    }
    if (d > 100) return box(id === "copper" ? t : id === "load" ? s : f);
    return box(f);
  }
  if (id === "beige" || id === "freeze" || id === "pipe") {
    if (group === "bolt") return box(m === WOOD ? (id === "freeze" ? t : f) : id === "beige" ? t : s);
    if (m === WOOD) {
      box(id === "beige" ? t : id === "freeze" ? s : f);
      if (top) {
        if (id === "pipe") {
          box(t, 6, 3, w - 8, h - 6);
          rail(a, 2);
        } else {
          box(f, 8, 3, 34, h - 6);
          box(t, 10, 5, 30, h - 10);
        }
      }
      if (side && id === "beige") {
        box(f, 7, 5, 4, h - 10);
        box(s, 14, 5, 37, 2);
        screw(56, 5);
      }
      if (side && id === "pipe") {
        box(t, 5, 3, w - 8, 3);
        box(a, 9, 7, 22, 1);
        screw(6, h - 6);
      }
      if (side && id === "freeze") {
        box(t, 0, h - 6, w, 6);
        box(f, 7, 3, 4, h - 8);
      }
      return;
    }
    if (d > 220) {
      box(y < 55 ? t : f);
      if (id === "freeze" && y > 55) {
        box(s);
        cap(t);
      }
      if (id === "pipe" && y > 55) rail(a, 2);
      return;
    }
    if (m !== STEEL) return;
    if (end) {
      panel(f);
      if (id === "pipe") slots(3, 4, 3, w - 6, 5, a);
      else if (id === "beige") box(a, 3, 3, 4, 2);
      else box(t, 3, 2, w - 6, 3);
      return;
    }
    if (id === "beige") {
      box(s);
      slots(7, 8, 4, 28, h - 8, t);
      box(f, w - 19, mid - 3, 13, 6);
      box(a, w - 17, mid - 1, 4, 2);
    }
    if (id === "freeze") {
      panel(t, 1);
      box(s, 8, 2, w - 20, h - 4);
      box(f, 12, 4, w - 29, h - 8);
      rail(a, 1);
    }
    if (id === "pipe") {
      box(s);
      box(f, 6, 3, w - 12, h - 6);
      slots(6, 9, mid - 3, w - 16, 6, a);
      box(t, w - 10, 0, 10, h);
    }
    return;
  }
  if (id === "sleep" || id === "trace" || id === "window") {
    if (group === "bolt") return box(a);
    if (group === "mag") {
      box(f);
      if (side && h > 5) slots(3, 4, 3, w - 6, h - 6, id === "sleep" ? t : a);
      return;
    }
    if (y > 98) {
      box(f);
      if (d < 50 && !end) {
        box(t, 2, 0, w - 4, h);
        box(a, 3, 0, 2, h);
      }
      if (d > 100) {
        box(t);
        if (id === "trace") slots(4, 8, mid - 2, 24, 4, a);
        if (id === "window") rail(a);
      }
      return;
    }
    if (m === GREEN_DARK) {
      box(t);
      if (top && d > 50) {
        panel(f, 2);
        if (id === "window") slots(5, 5, 5, w - 8, h - 10, a);
        else rail(a, 1);
      }
      return;
    }
    if (d > 300) {
      box(f);
      if (id === "trace") {
        for (let i = 0; i < 6; i++) box(i < 3 ? t : s, w - 12 - i * 10, 0, 6, h);
      }
      if (id === "window") rail(a, 1);
      return;
    }
    if (m === "#5c6b4a") {
      box(s);
      if (side && id === "sleep") {
        box(t, 0, h - 4, w, 4);
        if (z < 0) {
          box(f, 10, 6, 25, 9);
          box(a, 13, 9, 5, 2);
        }
      }
      if (!end && id === "trace") {
        box(t, 0, 0, w >> 1, h);
        box(f, 0, h - 4, w, 4);
        box(a, (w >> 1) - 3, 0, 3, h);
      }
      if (id === "window") {
        panel(t, 1);
        if (!end) {
          box(f, 3, 3, w - 6, h - 6);
          rail(a);
          if (side && z < 0) slots(3, 8, 7, 21, h - 14, "#4577fc");
        }
      }
      return;
    }
    return box(m === STEEL ? t : f);
  }
  if (group === "bolt") return box(a);
  if (group === "mag") {
    box(f);
    if (h > 6 && !end) {
      if (id === "queue" || id === "build" || id === "cache") {
        for (let i = 0; i < 5; i++) box(i < 2 ? t : a, 2, 2 + i * 5, w - 4, 3);
      } else if (id === "cop") {
        box(s, 2, 0, w - 4, h);
        rail(t, 3);
      } else box(t, 3, 0, w - 6, h);
    }
    return;
  }
  if (id === "dark" || id === "aurora" || id === "build") {
    if (m === SAND) {
      box(s);
      if (z < 0) {
        panel(t, 2);
        if (id === "build") slots(3, 3, mid - 3, w - 4, 6, a);
        else if (id === "aurora") {
          rail(a);
          light(2, mid + 2, w - 4, 2, "#5b43ff");
        } else if (top) box(a, 4, mid, w - 8, 1);
      } else if (!end) {
        box(f, 3, 2, w - 6, h - 4);
        if (id === "build") slots(5, 5, 3, w - 8, h - 6, t);
      }
      return;
    }
    if (m === SAND_DARK) return box(d > 20 ? a : t);
    if (y > 84) {
      box(f);
      if (end || top) box(id === "dark" ? t : a, 0, 0, w, 1, true);
      return;
    }
    if (m === STEEL) {
      if (end) {
        panel(f, 1);
        if (id === "dark") box(a, 3, 4, w - 6, 1);
        else if (id === "build") slots(3, 3, 4, w - 4, 4, a);
        else {
          light(2, 3, w - 4, 2, "#5946ff");
          light(2, 6, w - 4, 2);
        }
        return;
      }
      box(s);
      if (id === "dark") {
        box(t, 0, h - 4, w, 4);
        box(f, 5, 4, 36, h - 10);
        box(a, 9, 6, 12, 2);
        box(a, w - 14, 0, 3, h);
      }
      if (id === "build") {
        box(t, 0, 0, 29, h);
        box(f, 31, 3, w - 35, h - 6);
        slots(6, 35, mid - 4, w - 38, 8, a);
      }
      if (id === "aurora") {
        panel(f, 2);
        for (let i = 4; i < w - 4; i++) {
          const b = mid + Math.round(Math.sin(i / 11) * 3);
          light(i, b - 4, 1, 3, "#693cff");
          light(i, b - 1, 1, 3, "#299fff");
          light(i, b + 2, 1, 2);
        }
      }
      return;
    }
    if (m === INK && d > 110) {
      box(f);
      if (id !== "dark") rail(a, 1);
      return;
    }
    return box(m === RUBBER ? t : f);
  }
  if (m === RUBBER && side && d > 15) {
    box(f);
    box(t, 2, 3, w - 4, h - 6);
    if (id === "cop") box(s, 2, 3, w - 4, 4);
    if (id === "queue") box(s, w - 4, 4, 2, h - 8);
    if (id === "cache") screw(4, h - 8);
    return;
  }
  if (m === EDGE) {
    box(d > 80 ? (id === "cop" ? t : s) : f);
    if (d > 80 && id === "cop") box(s, 5, 0, 9, h);
    return;
  }
  if (m === INK && d > 100) {
    box(f);
    if (top && id === "queue") slots(3, w - 27, mid - 1, 24, 2, a);
    if (top && id === "cache") rail(t);
    return;
  }
  if (m === STEEL) {
    if (end) {
      panel(f);
      if (id === "cop") {
        light(3, 5, w - 6, 4, "#ff2839");
        light(3, h - 9, w - 6, 4);
      } else if (id === "cache") {
        box(t, 3, 3, w - 6, h - 6);
        box(f, 5, 5, w - 10, h - 10);
        light(6, 7, w - 12, 3);
        light(6, 12, w - 12, 3);
      } else slots(3, 3, mid - 4, w - 4, 8, a);
      return;
    }
    box(s);
    if (id === "queue") {
      box(t, 0, 0, 25, h);
      screw(5, 3);
      screw(5, h - 6);
      box(f, 25, 0, 5, h);
    }
    if (id === "cache") {
      panel(t);
      box(f, 6, 3, w - 12, h - 6);
      if (top) rail(a);
    }
    if (id === "cop") {
      box(t, 0, h - 6, w, 6);
      box(f, w - 14, 0, 14, h);
    }
    return;
  }
  if (m === STEEL_LIGHT) {
    box(f);
    if (side && id === "cop") {
      // "429", three glyphs of five rows, three bits to a row.
      const digits = [5, 5, 7, 1, 1, 7, 1, 7, 4, 7, 7, 5, 7, 1, 7];
      for (let i = 0; i < 15; i++)
        for (let j = 0; j < 3; j++)
          if (digits[i]! & (4 >> j)) light(24 + Math.floor(i / 5) * 5 + j, 2 + (i % 5), 1, 1, s);
      light(3, 2, 17, 5, "#ff2839");
      light(40, 2, 17, 5);
    } else if (id === "cache") slots(4, 4, 2, w - 6, h - 4, a);
    else if (id === "queue") slots(3, 35, 2, 22, h - 4, a);
  }
}
