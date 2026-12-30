import { it, expect, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { template, agents } from "@/src/agent-studio/training";
it("isolates visitors and authors, snapshots public versions and runs five dimensions before analysis", async () => {
  const dir = mkdtempSync(join(tmpdir(), "atlas-test-"));
  vi.stubEnv("STUDIO_DATA_DIR", dir);
  let running = 0,
    peak = 0;
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    running++;
    peak = Math.max(peak, running);
    await new Promise((r) => setTimeout(r, 8));
    running--;
    return String(init.body).includes("broken-agent")
      ? Response.json({}, { status: 429 })
      : Response.json({ choices: [{ message: { content: "已核对" } }] });
  });
  vi.stubGlobal("fetch", fetchMock);
  try {
    const { POST } = await import("@/app/atlas-api/route");
    const studio = await import("@/app/agent-studio/api/route");
    const request = (body: object, cookie = "", team = false) =>
      new Request(
        "http://localhost/" + (team ? "agent-studio/api?team=1" : "atlas-api"),
        {
          method: "POST",
          headers: {
            host: "localhost",
            origin: "http://localhost",
            cookie,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        },
      );
    const http = (body: object, cookie = "") => POST(request(body, cookie));
    const token = (res: Response) =>
      res.headers.get("set-cookie")!.split(";")[0];
    const bootstrap = await studio.POST(request({ action: "setup" }, "", true));
    const admin = token(bootstrap);
    const user = (await bootstrap.json()).user;
    const invite = await studio.POST(
      request(
        { action: "invite", name: "同事", grants: ["constraints"] },
        admin,
        true,
      ),
    );
    const login = await studio.POST(
      request({ action: "login", code: (await invite.json()).code }, "", true),
    );
    const member = (await login.json()).user;
    const publish = (
      id: string,
      action: string,
      revision: number,
      extra: object = {},
      asMember = false,
    ) =>
      studio.POST(
        request(
          {
            id,
            action,
            revision,
            account: asMember ? member.id : user.id,
            ...extra,
          },
          asMember ? token(login) : admin,
        ),
      );
    const q = { question: "岳麓山规划", places: ["岳麓山"], role: "设计研究" };
    expect((await http({ action: "run", ...q })).status).toBe(401);
    expect(
      (await publish("feedback", "publish", 0, { atlas: true }, true)).status,
    ).toBe(403);
    expect(
      (await publish("constraints", "activate", 0, { version: 1 }, true))
        .status,
    ).toBe(403);
    for (const a of agents) {
      const config = template(a);
      config.knowledge = [
        { title: "公开资料", url: "", body: "岳麓山规划证据" },
      ];
      config.skill = a[0] === "feedback" ? "broken-agent" : "公开方法";
      expect((await publish(a[0], "save", 0, { config })).ok).toBe(true);
      expect(
        (
          await publish(
            a[0],
            "publish",
            1,
            a[0] === "spatial" ? {} : { atlas: true },
            a[0] === "constraints",
          )
        ).ok,
      ).toBe(true);
      config.knowledge[0].body = "岳麓山规划私有草稿";
      expect((await publish(a[0], "save", 2, { config })).ok).toBe(true);
    }
    const preview = await (await http({ action: "search", ...q })).json();
    expect(preview.parts[8].version).toBeUndefined();
    expect(JSON.stringify(preview)).not.toContain("私有草稿");
    const signup = async (name: string) => {
      const result = await http({ action: "register", name });
      const data = await result.json();
      return {
        code: data.code,
        call: (body: object) =>
          http({ ...body, account: data.account.id }, token(result)),
      };
    };
    const a = await signup("甲"),
      b = await signup("乙");
    const personal = {
      endpoint: "https://api.deepseek.com",
      key: "private-test-key",
      model: "test",
    };
    expect(
      (
        await a.call({
          action: "run",
          ...q,
          personal: { ...personal, endpoint: "https://untrusted.example" },
        })
      ).status,
    ).toBe(400);
    const local = await a.call({ action: "run", ...q });
    await local.text();
    expect(fetchMock).not.toHaveBeenCalled();
    const directory = {
      action: "models",
      connection: { endpoint: personal.endpoint, key: personal.key },
    };
    expect((await http(directory)).status).toBe(401);
    expect(
      (
        await a.call({
          ...directory,
          connection: {
            ...directory.connection,
            endpoint: "https://untrusted.example",
          },
        })
      ).status,
    ).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: [
          { id: "deepseek-flash" },
          { id: "deepseek-flash" },
          { id: "deepseek-v4-pro" },
          { id: personal.key },
          { id: "<b>" },
        ],
      }),
    );
    const directoryResponse = await a.call(directory);
    expect(directoryResponse.headers.get("cache-control")).toContain(
      "no-store",
    );
    expect(await directoryResponse.json()).toEqual({
      models: ["deepseek-flash", "deepseek-v4-pro"],
    });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(personal.endpoint + "/models");
    expect(options.method).toBe("GET");
    expect(options.body).toBeUndefined();
    fetchMock.mockResolvedValueOnce(
      Response.json({ error: { message: personal.key } }, { status: 401 }),
    );
    const rejected = await a.call(directory);
    expect(rejected.status).toBe(502);
    expect(await rejected.text()).not.toContain(personal.key);
    fetchMock.mockClear();
    const requestPlan = {action:"design", places:["大王山"], question:"用步道连接三个节点", editing:false, personal};
    expect((await http(requestPlan)).status).toBe(401);
    expect((await a.call({...requestPlan, places:[]})).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
    const reply = (content: string) => Response.json({choices:[{message:{content}}]});
    for(const [editing, intent] of [[false,{count:3,waterfront:true,gentle:true}],[true,{node:2,move:"bus",half:true}]] as const){
      fetchMock.mockResolvedValueOnce(reply(JSON.stringify(intent)));
      const result=await a.call({...requestPlan,editing,question:editing?"把二号节点移近公交并减半高度":requestPlan.question});
      expect(result.status).toBe(200);
      expect(await result.json()).toEqual({intent});
    }
    fetchMock.mockResolvedValueOnce(reply('{"coordinates":[1,2]}'));
    expect(await (await a.call(requestPlan)).json()).toEqual({intent:null});
    fetchMock.mockResolvedValueOnce(reply('{"steps":[{"tool":"slope","value":15}]}'));
    const analysis=await a.call({...requestPlan,action:"analyze",question:"筛选坡度 15 度以下场地"});
    expect((await analysis.json()).steps[0].value).toBe(15);
    fetchMock.mockResolvedValueOnce(reply('{"name":"安静场地","triggers":["安静"],"steps":[{"tool":"nearest","op":"ge","value":800}]}'));
    const evolved=await a.call({...requestPlan,action:"evolve",question:"大王山哪里安静",methods:["陡坡保育范围"]});
    const proposal=(await evolved.json()).proposal;
    expect(proposal.steps[0]).toMatchObject({tool:"nearest",op:"ge",value:800});
    expect(fetchMock).toHaveBeenCalledTimes(5);
    fetchMock.mockClear();
    const stream = await a.call({
      action: "run",
      ...q,
      question: "岳麓山规划、交通、资源、商业与游客反馈",
      personal,
    });
    const text = await stream.text();
    expect(text).not.toContain(personal.key);
    expect(text).not.toContain("私有草稿");
    const events = text.trim().split("\n").map((l) => JSON.parse(l));
    expect(events[0].plan.map((p: { id: string }) => p.id)).toEqual([
      "constraints",
      "connectivity",
      "resources",
      "business",
      "feedback",
      "audit",
      "gaps",
    ]);
    expect(events[0].skipped).toEqual(["产业估值", "空间可视化"]);
    expect(events.some((e) => e.stage === "editing")).toBe(true);
    const { report } = JSON.parse(text.trim().split("\n").at(-1)!);
    expect(peak).toBe(5);
    expect(fetchMock).toHaveBeenCalledTimes(8);
    expect(report.parts[4].status).toBe("调用失败");
    expect(report.parts[5].status).toBe("已完成");
    expect(report.kind).toBe("综合");
    expect(report.brief.source).toBe("本地整理");
    expect(report.brief.note).toContain("未返回可解析");
    expect(JSON.parse(String(fetchMock.mock.calls[7][1].body)).max_tokens).toBe(
      28200,
    );
    const id = report.id;
    expect((await b.call({ action: "open", id })).status).toBe(404);
    expect(
      (await publish("constraints", "publish", 3, { atlas: true }, true)).ok,
    ).toBeTruthy();
    expect(
      (await (await http({ action: "search", ...q })).json()).parts[0].version,
    ).toBe(2);
    expect(
      (await a.call({ action: "follow", id, question: "私密追问", personal }))
        .ok,
    ).toBeTruthy();
    expect((await b.call({ action: "share", id, shared: true })).status).toBe(
      404,
    );
    expect(
      (await a.call({ action: "share", id, shared: true })).ok,
    ).toBeTruthy();
    const shared = await (await http({ action: "open", id })).json();
    expect(shared.report.parts[0].version).toBe(1);
    expect(shared.report.turns).toEqual([]);
    expect(
      (await b.call({ action: "follow", id, personal, question: "问题" }))
        .status,
    ).toBe(404);
    await a.call({ action: "share", id, shared: false });
    expect((await http({ action: "open", id })).status).toBe(404);
    const task = (await (await http({ action: "init" })).json()).tasks[0];
    await a.call({ action: "survey", task });
    await a.call({ action: "survey", task, note: "个人笔记" });
    expect((await (await b.call({ action: "tasks" })).json()).surveys).toEqual(
      [],
    );
    await a.call({ action: "logout" });
    expect((await a.call({ action: "mine" })).status).toBe(401);
    expect((await http({ action: "login", code: a.code })).ok).toBe(true);
    const file = readFileSync(join(dir, "atlas.sqlite"));
    expect(file.includes(personal.key)).toBe(false);
    expect(file.includes(a.code)).toBe(false);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  }
});
