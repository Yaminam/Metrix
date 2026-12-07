import "server-only";
import { EngineConfigError, EngineApiError } from "@/lib/engines/types";
import { fetchGeminiWithRetry } from "./gemini-client";

// Same rates/model as the primary Gemini connector (gemini.ts) - see that
// file for why the "-latest" lite alias is used instead of a pinned version.
const INPUT_PER_M = 0.1;
const OUTPUT_PER_M = 0.4;
const MODEL = "gemini-flash-lite-latest";

export async function callGeminiStructured(
  systemInstruction: string,
  userText: string,
  schema: object,
): Promise<{ data: unknown; costUsd: number }> {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) throw new EngineConfigError("GOOGLE_API_KEY is not set");

  const res = await fetchGeminiWithRetry(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`,
    {
      contents: [{ parts: [{ text: userText }] }],
      systemInstruction: { parts: [{ text: systemInstruction }] },
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: schema,
      },
    },
  );

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new EngineApiError(`Gemini request failed (${res.status}): ${body.slice(0, 300)}`);
  }

  const raw = await res.json();
  const text: string =
    raw.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";

  // A cut-off answer is not valid output even if the visible part parses; let the caller fall back.
  const finish: string | undefined = raw.candidates?.[0]?.finishReason;
  if (finish === "MAX_TOKENS") throw new EngineApiError("Gemini output was truncated");

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new EngineApiError("Gemini did not return valid structured JSON");
  }

  const inputTokens: number = raw.usageMetadata?.promptTokenCount ?? 0;
  const outputTokens: number =
    (raw.usageMetadata?.candidatesTokenCount ?? 0) + (raw.usageMetadata?.thoughtsTokenCount ?? 0);
  const costUsd = (inputTokens / 1_000_000) * INPUT_PER_M + (outputTokens / 1_000_000) * OUTPUT_PER_M;

  return { data, costUsd };
}
