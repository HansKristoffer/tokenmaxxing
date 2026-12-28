import { createRoot } from "react-dom/client";
import { bindDrive, driveFrame } from "./drive/session.ts";
import { fpsFrame, startFps } from "./fps/session.ts";
import { bindInput, updateSelf } from "./game/input.ts";
import { watchHudInsets } from "./game/inset.ts";
import { hearNusantara } from "./game/nusantara-sounds.ts";
import { hearTheHour } from "./game/oldtown.ts";
import { exposeForQa } from "./game/qa.ts";
import { startStage } from "./game/stage.ts";
import { hearThings } from "./game/thing-sounds.ts";
import { bindTouch } from "./game/touch.ts";
import { advanceRemotes, world } from "./game/world.ts";
import { tauri } from "./hud/AppUpdate.tsx";
import { Hud } from "./hud/Hud.tsx";
import { connect, signIn } from "./net.ts";
import { markCalm } from "./settings/graphics.ts";

const stage = document.getElementById("stage")!;
markCalm();
createRoot(document.getElementById("hud")!).render(<Hud />);

// In the desktop app, a link out of the game (a company's website) opens in the browser.
// The alias keeps the narrowing `if (app)` gives inside the listener.
const app = tauri;
if (app) {
  document.addEventListener("click", (e) => {
    const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
    if (!a || a.origin === location.origin) return;

    e.preventDefault();
    // An app from before `open_link` has no such command: the link opens in a new window instead.
    app.core.invoke("open_link", { url: a.href }).catch(() => window.open(a.href, "_blank"));
  });
}

exposeForQa();
watchHudInsets();
const token = await signIn();
if (token) {
  connect(token);
  startFps(stage);
  bindDrive(stage);
  bindInput(stage);
  bindTouch(stage);
  hearNusantara();
  startStage(stage, (now) => {
    if (!world.selfId) return false;
    const shooting = fpsFrame(now);
    driveFrame(now);
    hearThings();
    hearTheHour();
    if (!shooting) updateSelf(now);
    advanceRemotes(now);
    return true;
  });
}
