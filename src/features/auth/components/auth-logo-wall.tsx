import { MARKETED_ENGINES, type EngineId } from "@/config/engines";
import { EngineLogo } from "@/components/brand/engine-logo";
import { LogoMark } from "@/components/brand/logo";

// Auth brand-panel artwork: a tilted 3D wall of glossy tiles carrying the
// official AI-engine logos, with the occasional Orange Metrix tile mixed in.
// Columns drift up/down in alternating directions.
//
// Motion is transform-only CSS (see .animate-wall-up / .animate-wall-down in
// globals.css), so it runs on the compositor and never repaints the page.
// Each column renders its tiles twice and scrolls by exactly -50% for a
// seamless loop, tiles use bottom padding rather than `gap` so both halves
// are identical in height.

type Tile = EngineId | "av";

const COLUMNS = 7;
const TILES_PER_COLUMN = 6;

const columns = Array.from({ length: COLUMNS }, (_, c) => ({
  id: c,
  up: c % 2 === 0,
  duration: 38 + ((c * 7) % 5) * 6,
  tiles: Array.from({ length: TILES_PER_COLUMN }, (_, r): Tile =>
    (c + r * 2) % 9 === 4 ? "av" : MARKETED_ENGINES[(c * 2 + r) % MARKETED_ENGINES.length],
  ),
}));

function LogoTile({ tile }: { tile: Tile }) {
  if (tile === "av") {
    return (
      <div className="relative grid h-24 w-24 place-items-center overflow-hidden rounded-3xl bg-[#F05A36] font-mono text-xl font-bold text-[#171A1F] shadow-[0_24px_60px_-16px_rgba(240,90,54,0.6)]">
        <span className="absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.3),transparent_55%)]" />
        <LogoMark className="relative w-11" />
      </div>
    );
  }

  return (
    <div className="relative grid h-24 w-24 place-items-center overflow-hidden rounded-3xl border border-black/[0.06] bg-paper shadow-[0_22px_44px_-18px_rgba(20,22,28,0.45)] dark:border-line dark:shadow-[0_20px_44px_-16px_rgba(0,0,0,0.8)]">
      <span className="absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.9),transparent_55%)] dark:bg-[linear-gradient(135deg,rgba(255,255,255,0.08),transparent_55%)]" />
      <EngineLogo id={tile} variant="brand" className="relative h-10 w-10 text-text" />
    </div>
  );
}

export function AuthLogoWall() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden [perspective:1600px] [mask-image:radial-gradient(ellipse_80%_70%_at_50%_45%,black_45%,transparent_85%)]"
    >
      <div
        className="absolute top-[45%] left-1/2 flex gap-5"
        style={{ transform: "translate(-50%, -50%) rotateX(48deg) rotateZ(-32deg)" }}
      >
        {columns.map((column) => (
          <div
            key={column.id}
            className={`flex flex-col ${column.up ? "animate-wall-up" : "animate-wall-down"}`}
            style={{ animationDuration: `${column.duration}s` }}
          >
            {[...column.tiles, ...column.tiles].map((tile, i) => (
              <div key={i} className="pb-5">
                <LogoTile tile={tile} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
