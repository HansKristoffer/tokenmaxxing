/**
 * Faces, in pixels: every expression drawn once on a small canvas and laid over the front of a voxel head.
 * Changing a face is swapping a texture.
 */
import * as THREE from "three";

export type Expression = "neutral" | "happy" | "laugh" | "surprised" | "love" | "wink" | "focus" | "sleep";
/** What's drawn: an expression, or a frame of one (mid-blink, mid-word). */
export type Face = Expression | "blink" | "talk";

const PX = 14;
const PIXEL = {
  /** Over any skin: a shade down for the nose, a flush for the cheeks. */
  nose: "rgba(96,34,22,0.30)",
  cheek: "rgba(236,86,78,0.26)",
  eye: "#1b1520",
  shine: "#ffffff",
  brow: "#2b2028",
  mouth: "#5a1f2a",
  teeth: "#ffffff",
  tongue: "#ff8a9a",
  heart: "#ff4f8b",
};

/**
 * One expression, in pixels: the eyes on the fourth voxel row from the top (pixels 6–7), either side
 * of a nose voxel, and the mouth on the sixth (pixels 10–11).
 */
function drawVoxelFace(g: CanvasRenderingContext2D, face: Face): void {
  const dot = (color: string, ...xy: number[]) => {
    g.fillStyle = color;
    for (let i = 0; i < xy.length; i += 2) g.fillRect(xy[i]!, xy[i + 1]!, 1, 1);
  };
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const E = PIXEL.eye;
  // Each pair is drawn for the left eye at `x` and mirrored for the right.
  const both = (draw: (x: number, side: number) => void) => {
    draw(3, 1);
    draw(9, -1);
  };
  const open = (h = 2) =>
    both((x) => {
      rect(E, x, 8 - h, 2, h);
      dot(PIXEL.shine, x + 1, 8 - h);
    });
  const brows = (y = 4, slant = 0) =>
    both((x, side) => {
      rect(PIXEL.brow, x - (side > 0 ? 1 : 0), y, 3, 1);
      if (slant) dot(PIXEL.brow, side > 0 ? x + 1 : x, y + slant);
    });
  const smile = (wide = false) => {
    const [l, r] = wide ? [4, 9] : [5, 8];
    dot(PIXEL.mouth, l, 10, r, 10);
    rect(PIXEL.mouth, l + 1, 11, r - l - 1, 1);
  };
  const grin = () => {
    rect(PIXEL.teeth, 5, 10, 4, 1);
    rect(PIXEL.mouth, 5, 11, 4, 1);
  };
  rect(PIXEL.nose, 6, 8, 2, 2);
  dot(PIXEL.cheek, 1, 9, 2, 9, 11, 9, 12, 9);
  const happyEyes = (x: number) => dot(E, x - 1, 7, x, 6, x + 1, 6, x + 2, 7);
  switch (face) {
    case "neutral":
    case "talk":
      brows();
      open();
      break;
    case "blink":
      brows();
      rect(E, 3, 7, 2, 1);
      rect(E, 9, 7, 2, 1);
      break;
    case "happy":
      brows(3);
      both(happyEyes);
      break;
    case "laugh":
      brows(3);
      dot(E, 3, 5, 4, 6, 3, 7);
      dot(E, 10, 5, 9, 6, 10, 7);
      break;
    case "surprised":
      brows(2);
      both((x) => {
        rect(E, x, 5, 2, 3);
        dot(PIXEL.shine, x + 1, 5);
      });
      break;
    case "love":
      brows(3);
      both((x) => {
        dot(PIXEL.heart, x - 1, 5, x + 1, 5);
        rect(PIXEL.heart, x - 1, 6, 3, 1);
        dot(PIXEL.heart, x, 7);
      });
      break;
    case "wink":
      brows(3);
      rect(E, 3, 6, 2, 2);
      dot(PIXEL.shine, 4, 6);
      happyEyes(9);
      break;
    case "focus":
      brows(4, 1);
      rect(E, 3, 7, 2, 1);
      rect(E, 9, 7, 2, 1);
      break;
    case "sleep":
      rect(E, 2, 7, 3, 1);
      rect(E, 9, 7, 3, 1);
      break;
  }
  switch (face) {
    case "neutral":
    case "blink":
    case "wink":
      smile();
      break;
    case "talk":
      rect(PIXEL.mouth, 6, 10, 2, 2);
      break;
    case "happy":
    case "love":
      grin();
      break;
    case "laugh":
      rect(PIXEL.teeth, 4, 10, 6, 1);
      rect(PIXEL.mouth, 5, 11, 4, 2);
      rect(PIXEL.tongue, 6, 12, 2, 1);
      break;
    case "surprised":
      rect(PIXEL.mouth, 6, 10, 2, 3);
      break;
    case "focus":
      rect(PIXEL.mouth, 5, 11, 4, 1);
      break;
    case "sleep":
      rect(PIXEL.mouth, 6, 11, 2, 1);
      break;
  }
}

/** Each pixel is drawn this big: up close an edge is still sharp, and from afar the mipmaps keep it from sparkling. */
const PIXEL_SIZE = 6;

function pixelTexture(draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = PX * PIXEL_SIZE;
  canvas.height = PX * PIXEL_SIZE;
  const g = canvas.getContext("2d")!;
  g.scale(PIXEL_SIZE, PIXEL_SIZE);
  draw(g);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  // Each picture is kept for the page: whoever leaves must not free it for the rest.
  t.userData.shared = true;
  return t;
}

let glassesTexture: THREE.CanvasTexture | undefined;
/** Square frames round both eyes, to lay over a voxel face. */
export function voxelGlasses(): THREE.CanvasTexture {
  glassesTexture ??= pixelTexture((g) => {
    g.strokeStyle = "#1b1520";
    g.lineWidth = 1;
    for (const x of [2, 8]) g.strokeRect(x + 0.5, 5.5, 3, 3);
    g.fillStyle = "#1b1520";
    for (const x of [0, 6, 12]) g.fillRect(x, 6, 2, 1);
  });
  return glassesTexture;
}

const faces = new Map<Face, THREE.CanvasTexture>();
/** A face, drawn once per expression. */
export function faceTexture(face: Face): THREE.CanvasTexture {
  let t = faces.get(face);
  if (!t) {
    t = pixelTexture((g) => drawVoxelFace(g, face));
    faces.set(face, t);
  }
  return t;
}
