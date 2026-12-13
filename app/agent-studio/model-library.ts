import { z } from "zod";
import { useState } from "react";
import {
  endpointSchema,
  modelId,
  optionsSchema,
  preset,
  type Personal,
} from "@/src/agent-studio/personal";

export type Entry = Personal & {
  slot: string;
  label: string;
  verified?: boolean;
};
const savedEntry = z.object({
  slot: z.string().uuid(),
  endpoint: endpointSchema,
  format: z.enum(["openai", "anthropic"]).optional(),
  model: modelId,
  label: z.string().max(60),
  options: optionsSchema.optional(),
});
const saved = z.object({
  items: z.array(savedEntry),
  defaults: z.record(z.string(), z.string()),
});
type Library = {
  items: Entry[];
  defaults: Record<string, string>;
  remember: boolean;
};
export const title = (p: Entry) => p.label || p.model;
export const host = (p: Personal) =>
  preset(p.endpoint) ?? new URL(p.endpoint).host;
export function serialize(library: Library) {
  // Whitelist nonsecret fields. Keys and connection test results never leave memory.
  return JSON.stringify(saved.parse(library));
}
function restore(storage: string): Library {
  try {
    const parsed = saved.parse(
      JSON.parse(localStorage.getItem(storage) ?? "null"),
    );
    return {
      ...parsed,
      remember: true,
      items: parsed.items.map((p) => ({ ...p, key: "" })),
    };
  } catch {
    return { items: [], defaults: {}, remember: false };
  }
}
export function useLibrary(account: string) {
  const storage = "studio.models.v1." + account;
  const [library, set] = useState(() => restore(storage));
  const [warning, warn] = useState("");
  function update(patch: Partial<Library>) {
    const next = { ...library, ...patch };
    set(next);
    try {
      if (next.remember) localStorage.setItem(storage, serialize(next));
      else localStorage.removeItem(storage);
      warn("");
    } catch {
      warn("浏览器存储不可用，请检查本机隐私设置。");
    }
  }
  return { ...library, account, update, warning };
}
export type ModelLibrary = ReturnType<typeof useLibrary>;
