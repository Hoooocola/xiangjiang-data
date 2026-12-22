import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { serialize } from "@/app/agent-studio/model-library";
import {
  endpointSchema,
  providers,
  personalSchema,
} from "@/src/agent-studio/personal";
import { publicAddress, messageBody } from "@/src/agent-studio/model-service";
import type { Run } from "@/src/agent-studio/training";

const a = {
  slot: randomUUID(),
  model: "model-a",
  endpoint: providers[0][1],
  key: "fake-credential-one",
};
const b = {
  ...a,
  slot: randomUUID(),
  model: "model-b",
  key: "fake-credential-two",
};
const c = {
  ...a,
  slot: randomUUID(),
  endpoint: "https://api.anthropic.com/v1",
  model: "model-c",
  key: "fake-credential-three",
};
it("accepts 17 presets and normalizes custom URLs without credentials, queries or local access", () => {
  expect(
    new Set(providers.map(([, url]) => endpointSchema.parse(url))).size,
  ).toBe(17);
  expect(
    endpointSchema.parse(
      "https://gateway.example.org/api/v1/chat/completions/",
    ),
  ).toBe("https://gateway.example.org/api/v1");
  for (const bad of [
    "http://gateway.example.org",
    "https://a:b@a.org",
    "https://127.0.0.1",
    "https://[::1]",
    "https://foo.internal",
    "https://foo.example.com/api?token=a",
    "https://foo.example.com/../a",
    "https://example.com:8080",
  ])
    expect(endpointSchema.safeParse(bad).success).toBe(false);
  for (const ip of [
    "127.0.0.1",
    "10.10.2.1",
    "192.168.1.1",
    "::1",
    "169.254.169.254",
    "100.64.1.1",
    "172.16.0.10",
    "224.0.0.1",
  ])
    expect(publicAddress(ip)).toBe(false);
  expect(publicAddress("1.1.1.1")).toBe(true);
});
it("stores only non-secret metadata and selects the intended protocol and parameters", () => {
  const json = serialize({
    items: [{ ...a, label: "A", verified: true }],
    defaults: { resources: a.slot },
    remember: true,
  });
  expect(json).not.toContain(a.key);
  expect(json).not.toContain("verified");
  expect(json).toContain(a.slot);
  expect(
    messageBody(
      {
        ...a,
        options: {
          temperature: 0,
          topP: 0.6,
          maxTokens: 360,
          thinking: "enabled",
        },
      },
      "S",
      "U",
    ),
  ).toMatchObject({
    temperature: 0,
    top_p: 0.6,
    max_tokens: 25360,
    thinking: { type: "enabled" },
  });
  expect(messageBody(c, "S", "U")).toMatchObject({
    system: "S",
    messages: [{ role: "user", content: "U" }],
  });
  expect(
    messageBody({ ...a, endpoint: "https://api.openai.com/v1" }, "S", "U"),
  ).toHaveProperty("max_completion_tokens");
  const openai = { ...a, endpoint: "https://api.openai.com/v1", options: { maxTokens: 3200 } };
  expect(messageBody({ ...openai, model: "gpt-6.3-astra" }, "S", "U")).toMatchObject({
    max_completion_tokens: 28200,
  });
  expect(messageBody({ ...openai, model: "gpt-4o" }, "S", "U")).toMatchObject({
    max_completion_tokens: 3200,
  });
  const deepseek = { ...a, endpoint: "https://api.deepseek.com", model: "deepseek-v4-pro" };
  expect(messageBody({ ...deepseek, options: { maxTokens: 3200 } }, "S", "U")).toMatchObject({
    max_tokens: 28200,
  });
  expect(
    messageBody({ ...deepseek, options: { maxTokens: 3200, thinking: "disabled" } }, "S", "U"),
  ).toMatchObject({ max_tokens: 3200 });
  expect(
    personalSchema.safeParse({ ...a, options: { timeout: 9999 } }).success,
  ).toBe(false);
});
it("isolates discovery, probe, three concurrent responses, one failure and a single retry", async () => {
  const dir = mkdtempSync(join(tmpdir(), "studio-model-test-"));
  vi.stubEnv("STUDIO_DATA_DIR", dir);
  vi.resetModules();
  let fail = true;
  let parallel = 0,
    max = 0;
  const upstream = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith("/models"))
      return Response.json({
        data: [
          { id: a.model },
          { id: a.model },
          { id: a.key },
          { id: "bad id" },
        ],
      });
    parallel++;
    max = Math.max(parallel, max);
    await new Promise((resolve) => setTimeout(resolve, 8));
    parallel--;
    const body = JSON.parse(String(init.body));
    if (body.model === b.model && fail)
      return Response.json({ error: { message: b.key } }, { status: 429 });
    if (body.model === c.model)
      return Response.json({
        content: [{ type: "text", text: "第三份" }],
        usage: { input_tokens: 4, output_tokens: 7 },
      });
    return Response.json({
      choices: [{ message: { content: "第一份 " + a.key } }],
    });
  });
  vi.stubGlobal("fetch", upstream);
  try {
    const { POST } = await import("@/app/agent-studio/api/route");
    function call(input: object, cookie = "", team = false) {
      return POST(
        new Request(
          "http://localhost/agent-studio/api" + (team ? "?team=1" : ""),
          {
            method: "POST",
            headers: {
              host: "localhost",
              "content-type": "application/json",
              cookie,
            },
            body: JSON.stringify(input),
          },
        ),
      );
    }
    const setup = await call({ action: "setup" }, "", true);
    const cookie = setup.headers.get("set-cookie")!.split(";")[0];
    const account = (await setup.json()).user.id;
    const post = (body: object) =>
      call({ id: "resources", account, ...body }, cookie);
    expect((await call({ action: "models", connection: a })).status).toBe(401);
    expect(
      (await post({ action: "probe", account: "other", personal: a })).status,
    ).toBe(403);
    expect(upstream).not.toHaveBeenCalled();
    expect(
      await (await post({ action: "models", connection: a })).json(),
    ).toEqual({ models: [a.model] });
    expect(await (await post({ action: "probe", personal: a })).json()).toEqual(
      { ok: true },
    );
    expect(String(upstream.mock.calls[1][1].body)).toContain("Connection test");
    upstream.mockClear();
    const base = {
      action: "run",
      revision: 0,
      question: "书堂山",
      mode: "model",
    };
    for (const compare of [[a], [a, a], [a, b, c, a]])
      expect((await post({ ...base, compare })).status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
    const { state } = await (
      await post({ ...base, compare: [a, b, c] })
    ).json();
    expect(max).toBe(3);
    expect(state.revision).toBe(1);
    const runs: Run[] = state.runs;
    expect(runs).toHaveLength(3);
    expect(new Set(runs.map((r) => r.comparison)).size).toBe(1);
    expect(new Set(runs.map((r) => r.version)).size).toBe(1);
    expect(runs[1].error).toContain("429");
    expect(runs[2]).toMatchObject({ answer: "第三份", tokens: 11 });
    expect(upstream.mock.calls[2][0]).toBe(c.endpoint + "/messages");
    expect(upstream.mock.calls[2][1].headers).toMatchObject({
      "x-api-key": c.key,
    });
    expect(upstream.mock.calls[0][1].headers).toMatchObject({
      Authorization: "Bearer " + a.key,
    });
    expect(upstream.mock.calls[1][1].headers).toMatchObject({
      Authorization: "Bearer " + b.key,
    });
    for (const p of [a, b, c])
      expect(JSON.stringify(state)).not.toContain(p.key);
    expect((await post({ ...base, compare: [a, b] })).status).toBe(409);
    const retry = { ...base, revision: 1, retryOf: runs[1].id, personal: b };
    expect((await post({ ...retry, personal: a })).status).toBe(400);
    fail = false;
    const next = (await (await post(retry)).json()).state;
    expect(next.runs[0]).toMatchObject({
      comparison: runs[1].comparison,
      retryOf: runs[1].id,
      position: 1,
    });
    expect(next.runs.slice(1)).toEqual(runs);
    expect(next.draft).toEqual(state.draft);
    expect((await post({ ...retry, revision: 2 })).status).toBe(400);
    expect(upstream).toHaveBeenCalledTimes(4);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  }
});
