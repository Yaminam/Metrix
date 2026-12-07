// Each assistant's own brand colours, for the playful marketing pieces (stickers, podium).
// The app's chart palette (ENGINE_META.colorVar) is tuned for charts, not for brand recognition.
// Grok is drawn inverted, black on white, so it isn't a twin of ChatGPT.
export const ENGINE_BRAND: Record<string, { background: string; ink: string; muted: string; outlined?: boolean }> = {
  chatgpt: { background: "#0d0d0d", ink: "#ffffff", muted: "rgba(255,255,255,0.65)" },
  gemini: { background: "linear-gradient(135deg, #4796e3 0%, #6f7de0 40%, #9177c7 70%, #ca6673 100%)", ink: "#ffffff", muted: "rgba(255,255,255,0.8)" },
  claude: { background: "#d97757", ink: "#ffffff", muted: "rgba(255,255,255,0.8)" },
  perplexity: { background: "linear-gradient(160deg, #20808d 0%, #13525a 100%)", ink: "#ffffff", muted: "rgba(255,255,255,0.75)" },
  grok: { background: "#ffffff", ink: "#0d0d0d", muted: "rgba(13,13,13,0.55)", outlined: true },
};
