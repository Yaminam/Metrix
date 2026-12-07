import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BRAND_INK, BRAND_ORANGE, LOGO_MARK_PATH } from "@/components/brand/logo";
import { SITE_NAME } from "@/config/site";

export const OG_SIZE = { width: 1200, height: 630 };

const SLATE_ON_INK = "#A4ABB5";

// Manrope is the brand headline face. Read once per server process; the paths are traced into the
// standalone build because they are built from process.cwd() literals.
let fonts: Promise<{ name: string; data: Buffer; weight: 700 | 800; style: "normal" }[]> | null = null;
function loadFonts() {
  fonts ??= Promise.all([
    readFile(join(process.cwd(), "src/assets/fonts/manrope-700.woff")),
    readFile(join(process.cwd(), "src/assets/fonts/manrope-800.woff")),
  ]).then(([bold, extraBold]) => [
    { name: "Manrope", data: bold, weight: 700 as const, style: "normal" as const },
    { name: "Manrope", data: extraBold, weight: 800 as const, style: "normal" as const },
  ]);
  return fonts;
}

function Mark({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={(size * 136) / 169} viewBox="0 0 169 136">
      <path fill={color} d={LOGO_MARK_PATH} />
    </svg>
  );
}

/**
 * Shared 1200x630 social card in the Metrix identity: Ink field, white Manrope headline, an Orange
 * block behind the highlighted phrase, and an oversized Orange mark bleeding off the bottom-right.
 * `highlight` must be a substring of `title`; it is set on the Orange block and never wraps.
 */
export async function ogCard({
  eyebrow,
  title,
  subtitle,
  highlight,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  highlight?: string;
}) {
  const fontSize = title.length > 70 ? 54 : title.length > 45 ? 64 : 80;
  const at = highlight ? title.indexOf(highlight) : -1;
  const before = at >= 0 ? title.slice(0, at) : title;
  const after = at >= 0 ? title.slice(at + highlight!.length) : "";
  const words = (s: string) => s.split(/\s+/).filter(Boolean);
  const word = (w: string, key: string) => (
    <div key={key} style={{ display: "flex", marginRight: fontSize * 0.2 }}>
      {w}
    </div>
  );

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          overflow: "hidden",
          background: BRAND_INK,
          color: "#FFFFFF",
          fontFamily: "Manrope",
          padding: "64px 72px",
        }}
      >
        {/* Oversized Orange mark, cropped by the frame like the identity sheet's social card. */}
        <div style={{ position: "absolute", right: -170, bottom: -190, display: "flex" }}>
          <Mark size={620} color={BRAND_ORANGE} />
        </div>
        {/* A hairline grid fading in from the top-right keeps the field from reading as flat. */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.045) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
          }}
        />

        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", position: "relative" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <Mark size={50} color="#FFFFFF" />
              <div style={{ display: "flex", fontSize: 44, fontWeight: 800, letterSpacing: -2.4, lineHeight: 1 }}>
                {SITE_NAME.toLowerCase()}
              </div>
            </div>
            <div style={{ display: "flex", fontSize: 20, fontWeight: 700, color: SLATE_ON_INK, textTransform: "uppercase", letterSpacing: 5 }}>
              {eyebrow}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 26, maxWidth: 820 }}>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                fontSize,
                fontWeight: 800,
                lineHeight: 1.1,
                letterSpacing: -fontSize * 0.035,
              }}
            >
              {words(before).map((w, i) => word(w, `b${i}`))}
              {at >= 0 && (
                <div
                  style={{
                    display: "flex",
                    background: BRAND_ORANGE,
                    padding: `0 ${fontSize * 0.16}px`,
                    marginLeft: -fontSize * 0.08,
                    marginRight: fontSize * 0.2,
                  }}
                >
                  {highlight}
                </div>
              )}
              {words(after).map((w, i) => word(w, `a${i}`))}
            </div>
            <div style={{ display: "flex", fontSize: 27, fontWeight: 700, color: SLATE_ON_INK, lineHeight: 1.4, maxWidth: 720 }}>{subtitle}</div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 21, fontWeight: 700, color: SLATE_ON_INK }}>
            <div style={{ width: 10, height: 10, background: BRAND_ORANGE }} />
            ChatGPT · Gemini · Claude · Perplexity · Grok
          </div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: await loadFonts() },
  );
}
