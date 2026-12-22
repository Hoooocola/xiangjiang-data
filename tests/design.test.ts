import { it, expect } from "vitest";
import { parseDesign } from "@/src/atlas/design";
it("allows only valid design requests, no invented coordinates or contradictory heights", () => {
  expect(parseDesign('{"count":3,"waterfront":true,"gentle":true}', false)).toMatchObject({ count: 3 });
  expect(parseDesign('{"move":"bus","half":true}', true)).toEqual({ move: "bus", half: true });
  for (const raw of [
    "{}",
    '{"node":2,"height":31}',
    '{"height":6,"half":true}',
    '{"move":"north","lat":0}',
    "{}extra{}",
  ])
    expect(parseDesign(raw, true)).toBeUndefined();
});
