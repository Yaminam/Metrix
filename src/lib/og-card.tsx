import { ImageResponse } from "next/og";
import { SITE_NAME } from "./site";

export const OG_SIZE = { width: 1200, height: 630 };

/** Shared 1200x630 social card: monochrome brand mark, headline, one line of context. */
export function ogCard({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle: string }) {
  const fontSize = title.length > 70 ? 56 : title.length > 45 ? 64 : 76;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#111111",
          color: "#FFFFFF",
          padding: "72px 80px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 15,
              background: "#F7F7F4",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            <div style={{ width: 9, height: 32, borderRadius: 5, background: "#111111" }} />
            <div style={{ width: 8, height: 14, borderRadius: 4, background: "#C6FF3D" }} />
            <div style={{ width: 9, height: 32, borderRadius: 5, background: "#111111" }} />
          </div>
          <div style={{ display: "flex", fontSize: 36, fontWeight: 600, letterSpacing: -1 }}>
            {SITE_NAME}
          </div>
          <div style={{ fontSize: 22, color: "#A1A1A6", marginLeft: 12, textTransform: "uppercase", letterSpacing: 3 }}>{eyebrow}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize, fontWeight: 700, lineHeight: 1.08, letterSpacing: -2 }}>{title}</div>
          <div style={{ fontSize: 30, color: "#A1A1A6", lineHeight: 1.35 }}>{subtitle}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, color: "#A1A1A6" }}>
          <div>ChatGPT · Gemini · Claude · Perplexity · Grok</div>
          <div>{SITE_NAME}</div>
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
