/**
 * Just enough of a browser for the kit's painted textures to be "built" without one (tests and
 * `scripts/perf/counts.ts`).
 */
export function installHeadlessGlobals(): void {
  const ctx = new Proxy(
    {},
    {
      get: (_t, k) => {
        if (k === "canvas") return {};
        if (k === "getImageData") {
          return (_x: number, _y: number, w: number, h: number) => ({
            data: new Uint8ClampedArray(w * h * 4),
            width: w,
            height: h,
          });
        }
        return () => ({ addColorStop() {} });
      },
      set: () => true,
    },
  );
  const fake = { width: 0, height: 0, style: {}, getContext: () => ctx, addEventListener() {} };
  Object.assign(globalThis, {
    Image: class {
      onload?: () => void;
      set src(_v: string) {}
    },
    document: { createElement: () => ({ ...fake }), body: { append() {} }, addEventListener() {} },
    window: globalThis,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    // Some views import the net client, which reads where the page is served from. Nothing answers on this port.
    location: {
      search: "",
      origin: "http://localhost:1",
      href: "http://localhost:1/",
      protocol: "http:",
      host: "localhost:1",
    },
    navigator: { userAgent: "bun" },
  });
}
