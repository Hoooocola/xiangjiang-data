// @vitest-environment node
import { it, expect } from "vitest";
import { textModels } from "../user-atlas/model-picker";

it("keeps chat models from a provider list and puts recommended ids first", () => {
  const live = [
    "dall-e-3",
    "gpt-5.4-mini",
    "gpt-6-luna",
    "gpt-6.3-astra",
    "gpt-6.3-astra-realtime",
    "text-embedding-3-large",
    "tts-1",
    "whisper-1",
  ];
  expect(textModels(live, ["gpt-6.3-astra", "gpt-6.2-sol"])).toEqual(["gpt-6.3-astra", "gpt-5.4-mini", "gpt-6-luna"]);
});
