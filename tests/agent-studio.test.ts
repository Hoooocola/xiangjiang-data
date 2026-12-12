import { expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  agents,
  template,
  configSchema,
  retrieve,
  grade,
} from "@/src/agent-studio/training";

it("validates all nine templates, checks inclusion and exclusion, and respects disabled retrieval", () => {
  expect(agents).toHaveLength(9);
  for (const agent of agents) configSchema.parse(template(agent));
  const draft = template(agents[0]);
  draft.knowledge.push({ title: "公告", body: "山地规划", url: "" });
  expect(retrieve(draft, "规划")).toHaveLength(1);
  expect(retrieve({ ...draft, retrieval: false }, "规划")).toHaveLength(0);
  expect(grade("缺口，已实地核实", draft.cases[0]).pass).toBe(false);
  expect(grade("缺口", draft.cases[0]).pass).toBe(true);
});

it("protects concurrent drafts and runs published skills with evidence, without giving the model the answer key", async () => {
  const dir = mkdtempSync(join(tmpdir(), "agent-studio-"));
  vi.stubEnv("STUDIO_DATA_DIR", dir);
  vi.stubEnv("STUDIO_MODEL", "test");
  vi.stubEnv("STUDIO_BASE_URL", "https://example.invalid");
  vi.stubEnv("STUDIO_API_KEY", "must-never-fallback");
  const fetchMock = vi.fn<
    (url: string, init: RequestInit) => Promise<Response>
  >(async () =>
    Response.json({ choices: [{ message: { content: "测试回答" } }] }),
  );
  vi.stubGlobal("fetch", fetchMock);
  try {
    const { POST } = await import("@/app/agent-studio/api/route");
    const api = (body: object, cookie = "", team = false) =>
      POST(
        new Request(
          "http://localhost/agent-studio/api" + (team ? "?team=1" : ""),
          {
            method: "POST",
            headers: {
              host: "localhost",
              "Content-Type": "application/json",
              cookie,
            },
            body: JSON.stringify(body),
          },
        ),
      );
    const setup = await api({ action: "setup" }, "", true);
    const cookie = setup.headers.get("set-cookie")!.split(";")[0];
    const admin = (await setup.json()).user;
    const post = (body: object) =>
      api({ account: admin.id, id: "constraints", ...body }, cookie);
    expect((await api({ action: "save" })).status).toBe(401);
    const invite = await api(
      { action: "invite", name: "同事", grants: ["resources"] },
      cookie,
      true,
    );
    const login = await api(
      { action: "login", code: (await invite.json()).code },
      "",
      true,
    );
    const colleague = (await login.json()).user;
    const other = login.headers.get("set-cookie")!.split(";")[0];
    const train = (body: object) =>
      api({ account: colleague.id, id: "resources", ...body }, other);
    expect((await train({ action: "publish", revision: 0 })).status).toBe(403);
    expect(
      (
        await train({
          id: "constraints",
          action: "run",
          revision: 0,
          question: "测试",
        })
      ).status,
    ).toBe(403);
    expect(
      (await train({ action: "run", revision: 0, question: "测试" })).ok,
    ).toBe(true);
    expect(
      (
        await api(
          { action: "invite", name: "越权", grants: ["audit"] },
          other,
          true,
        )
      ).status,
    ).toBe(403);
    expect(
      (await api({ action: "disable", id: colleague.id }, cookie, true)).ok,
    ).toBe(true);
    expect(
      (await train({ action: "run", revision: 1, question: "测试" })).status,
    ).toBe(401);
    const personal = {
      endpoint: "https://api.deepseek.com",
      model: "demo",
      key: "unit-test-personal-only",
    };
    expect(
      (
        await post({
          action: "run",
          question: "测试",
          revision: 0,
          mode: "model",
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await post({
          action: "run",
          question: "测试",
          revision: 0,
          mode: "model",
          personal: { ...personal, endpoint: "http://localhost" },
        })
      ).status,
    ).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
    const config = template(agents[0]);
    config.skill = "已发布技能";
    config.knowledge.push({
      title: "原始资料",
      url: "",
      body: "山地规划测试摘要",
    });
    config.cases = [
      { question: "规划", required: "不可透露的评分词", forbidden: "" },
    ];
    expect((await post({ action: "save", revision: 0, config })).ok).toBe(true);
    expect((await post({ action: "save", revision: 0, config })).status).toBe(
      409,
    );
    expect((await post({ action: "publish", revision: 1 })).ok).toBe(true);
    expect(
      (
        await post({
          action: "save",
          revision: 2,
          config: { ...config, skill: "更新草稿" },
        })
      ).ok,
    ).toBe(true);
    const response = await post({
      action: "invoke",
      question: "规划",
      mode: "model",
      personal,
    });
    expect(await response.json()).toMatchObject({
      answer: "测试回答",
      published: 1,
    });
    expect(fetchMock.mock.calls[0][1].headers).toMatchObject({
      Authorization: "Bearer " + personal.key,
    });
    const body = String(fetchMock.mock.calls[0][1].body);
    expect(body).toContain("已发布技能");
    expect(body).toContain("山地规划测试摘要");
    expect(body).not.toContain("更新草稿");
    expect(body).not.toContain("不可透露的评分词");
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { error: { message: "Model Not Exist " + personal.key } },
        { status: 400 },
      ),
    );
    const failure = await post({
      action: "invoke",
      question: "规划",
      mode: "model",
      personal,
    });
    const report = await failure.json();
    expect(report.error).toContain("模型 ID");
    expect(JSON.stringify(report)).not.toContain(personal.key);
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    rmSync(dir, { recursive: true, force: true });
  }
});

it("allows only the configured cloud origin and restores the administrator from a verifier on a fresh volume", async () => {
  const { createHash, randomBytes } = await import("node:crypto");
  const dir = mkdtempSync(join(tmpdir(), "studio-cloud-"));
  const code = randomBytes(32).toString("base64url");
  vi.resetModules();
  vi.stubEnv("STUDIO_DATA_DIR", dir);
  vi.stubEnv("STUDIO_ORIGIN", "");
  vi.stubEnv("RAILWAY_PUBLIC_DOMAIN", "studio.example.org");
  vi.stubEnv(
    "STUDIO_ADMIN_SHA256",
    createHash("sha256").update(code).digest("hex"),
  );
  try {
    const { GET, POST } = await import("@/app/agent-studio/api/route");
    const url = "https://studio.example.org/agent-studio/api?team=1";
    const headers = {
      host: "studio.example.org",
      "content-type": "application/json",
      origin: "https://studio.example.org",
    };
    const login = (origin: string) =>
      POST(
        new Request(url, {
          method: "POST",
          headers: { ...headers, origin },
          body: JSON.stringify({ action: "login", code }),
        }),
      );
    const info = await GET(new Request(url, { headers }));
    expect(await info.json()).toMatchObject({ user: null, setup: false });
    expect((await login("https://untrusted.example.org")).status).toBe(403);
    const session = await login(headers.origin);
    expect(session.headers.get("set-cookie")).toContain("; Secure");
    expect(await session.json()).toMatchObject({ user: { admin: true } });
  } finally {
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  }
});
