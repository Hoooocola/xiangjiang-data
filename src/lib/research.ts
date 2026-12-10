import type { EvidenceCard, Recommendation } from "../types";

export interface RealTaskEvent {
  id: string;
  state: "queued" | "running" | "done" | "blocked";
  theme?: string;
  count?: number;
}

export interface RealRunCallbacks {
  onTask: (event: RealTaskEvent) => void;
  onCard: (card: EvidenceCard) => void;
  onDone: () => void;
  onError: (message: string) => void;
}

export async function runRealResearch(
  input: { place: string; question: string; scope?: string; intensity?: string; placeLat?: number; placeLon?: number },
  callbacks: RealRunCallbacks
): Promise<void> {
  let response: Response;
  try {
    response = await fetch("/api/research/run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input)
    });
  } catch (error) {
    callbacks.onError("连不上本地 API 服务：" + (error instanceof Error ? error.message : String(error)));
    return;
  }

  if (!response.ok || !response.body) {
    const text = await response.text().catch(() => "");
    callbacks.onError("API " + response.status + " " + text.slice(0, 240));
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let sawDone = false;

  const dispatch = (block: string) => {
    let event = "message";
    let data = "";
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) data += line.slice(5).trim();
    }
    if (!data) return;
    let payload: unknown;
    try {
      payload = JSON.parse(data);
    } catch {
      return;
    }
    if (event === "task") callbacks.onTask(payload as RealTaskEvent);
    else if (event === "card") callbacks.onCard(payload as EvidenceCard);
    else if (event === "done") {
      sawDone = true;
      callbacks.onDone();
    } else if (event === "error") {
      const message = (payload as { message?: string }).message ?? "未知错误";
      callbacks.onError(message);
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split("\n\n");
      buffer = blocks.pop() ?? "";
      for (const block of blocks) dispatch(block);
    }
    if (buffer.trim()) dispatch(buffer);
    if (!sawDone) callbacks.onDone();
  } catch (error) {
    callbacks.onError("流中断：" + (error instanceof Error ? error.message : String(error)));
  }
}

export interface PlaceCandidate {
  name: string;
  district?: string;
  lat?: number;
  lon?: number;
  confidence: "high" | "medium" | "low";
  verified: boolean;
  source: "known" | "model" | "manual";
  note?: string;
}

export async function resolvePlace(q: string): Promise<PlaceCandidate[]> {
  const response = await fetch("/api/place/resolve?q=" + encodeURIComponent(q));
  if (!response.ok) throw new Error("地点解析失败：" + response.status);
  const data = (await response.json()) as { candidates?: PlaceCandidate[] };
  return Array.isArray(data.candidates) ? data.candidates : [];
}

export async function synthesizeResearch(input: {
  place: string;
  question: string;
  cards: EvidenceCard[];
}): Promise<Recommendation[]> {
  const response = await fetch("/api/research/synthesize", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input)
  });
  const data = (await response.json().catch(() => ({}))) as {
    recommendations?: Recommendation[];
    error?: string;
  };
  if (!response.ok) throw new Error(data.error ?? "综合失败：" + response.status);
  return Array.isArray(data.recommendations) ? data.recommendations : [];
}
