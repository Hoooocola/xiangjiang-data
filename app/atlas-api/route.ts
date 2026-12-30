import { z } from "zod";
import { allowed, identity } from "@/src/agent-studio/team";
import {
  connectionSchema,
  personalSchema,
  preset,
  providers,
} from "@/src/agent-studio/personal";
import { listModels, safeError } from "@/src/agent-studio/model-service";
import {
  published,
  lookup,
  research,
  schedule,
  follow,
  type Part,
} from "@/src/atlas/research";
import * as store from "@/src/atlas/store";
import { planAnalysis, proposeMethod } from "@/src/atlas/analysis";
import { planDesign } from "@/src/atlas/design";

export const runtime = "nodejs";
const personal = personalSchema.refine(
  (p) => !!preset(p.endpoint) && !p.options && !p.format,
);
const question = z.string().trim().min(1).max(480),
  id = z.string().uuid();
const scope = {
  question,
  places: z.array(z.string().trim().min(1).max(30)).max(11),
  role: z.enum(["公众探索", "设计研究", "城市运营", "产业研究", "学术研究"]),
};
const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("init") }),
  z.object({
    action: z.literal("models"),
    connection: connectionSchema.refine(
      (p) => !!preset(p.endpoint) && !p.format,
    ),
  }),
  z.object({
    action: z.literal("login"),
    code: z.string().trim().min(1).max(100),
  }),
  z.object({
    action: z.literal("register"),
    name: z.string().trim().min(1).max(30),
  }),
  z.object({ action: z.literal("logout") }),
  z.object({ action: z.literal("public") }),
  z.object({ action: z.literal("open"), id }),
  z.object({ action: z.literal("search"), ...scope }),
  z.object({ action: z.literal("mine") }),
  z.object({ action: z.literal("tasks") }),
  z.object({
    action: z.literal("survey"),
    task: z.string().refine((t) => store.tasks.includes(t)),
    note: z.string().trim().min(1).max(2000).optional(),
  }),
  z.object({ action: z.literal("share"), id, shared: z.boolean() }),
  z.object({
    action: z.literal("run"),
    ...scope,
    personal: personal.optional(),
  }),
  z.object({ action: z.literal("follow"), id, question, personal }),
  z.object({
    action: z.literal("design"),
    question,
    places: z.array(z.string().trim().min(1).max(30)).length(1),
    editing: z.boolean(),
    personal,
  }),
  z.object({
    action: z.literal("analyze"),
    question,
    places: z.array(z.string().trim().min(1).max(30)).length(1),
    personal,
  }),
  z.object({
    action: z.literal("evolve"),
    question,
    places: z.array(z.string().trim().min(1).max(30)).max(11),
    methods: z.array(z.string().trim().min(1).max(20)).max(24).default([]),
    personal,
  }),
]);
const json = (data: unknown, status = 200, cookie?: string) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      ...(cookie ? { "Set-Cookie": cookie } : {}),
    },
  });
const fail = (error: string, status = 400) => json({ error }, status);
const active = new Set<string>();
const rates = new Map<string, number>();
let minute = 0;
function limited(key: string, n: number) {
  const now = Math.floor(Date.now() / 60000);
  if (now !== minute) {
    rates.clear();
    minute = now;
  }
  const count = 1 + (rates.get(key) || 0);
  if (rates.size > 10000) return true;
  rates.set(key, count);
  return count > n;
}
export async function POST(req: Request) {
  if (
    !allowed(req) ||
    !req.headers.get("origin") ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return fail("请从本站操作", 403);
  if (Number(req.headers.get("content-length")) > 16000)
    return fail("请求太长", 413);
  const ip =
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",").at(-1) ||
    "local";
  if (limited(ip, 120)) return fail("操作频繁，请稍后再试", 429);
  const raw = await req.json().catch(() => null);
  const parsed = command.safeParse(raw);
  if (!parsed.success)
    return fail("请检查问题、地点及模型配置，使用服务商提供的完整模型 ID");
  const input = parsed.data;
  const account = store.reader(req);
  if (input.action === "init")
    return json({
      account,
      team: !!identity(req),
      providers,
      tasks: store.tasks,
    });
  if (input.action === "logout") return json({}, 200, store.logout(req));
  if (input.action === "register" || input.action === "login") {
    if (limited(input.action + ip, input.action === "register" ? 6 : 20))
      return fail("操作频繁，请稍后再试", 429);
    const result = store.signIn(req, input);
    return result
      ? json({ account: result.account, code: result.code }, 200, result.header)
      : fail("个人登录码无效", 401);
  }
  if (input.action === "public") return json({ items: store.list() });
  if (input.action === "search")
    return json({ parts: lookup(published(), input) });
  if (input.action === "open") {
    const entry = store.read(input.id, account?.id);
    return entry ? json(entry) : fail("研究未公开或已移除", 404);
  }
  if (!account || raw.account !== account.id)
    return fail("请重新登录后操作", 401);
  const owner = account.id;
  if (input.action === "models") {
    if (limited("directory:" + owner, 10))
      return fail("读取过于频繁，请稍后重试", 429);
    try {
      return json({ models: await listModels(input.connection, req.signal) });
    } catch (e) {
      return fail(safeError(e), 502);
    }
  }
  if (input.action === "mine") return json({ items: store.list(owner) });
  if (input.action === "tasks") return json({ surveys: store.surveys(owner) });
  if (input.action === "survey")
    return store.participate(owner, input.task, input.note)
      ? json({})
      : fail("请先认领该任务");
  if (input.action === "share")
    return store.share(owner, input.id, input.shared)
      ? json({})
      : fail("找不到个人研究", 404);
  const key = input.personal?.key;
  if (
    key &&
    [input.question, ...("places" in input ? input.places : [])].some((s) =>
      s.includes(key),
    )
  )
    return fail("请勿将密钥写入研究问题");
  if (input.action === "design") {
    if (limited("design" + owner, 10)) return fail("操作过于频繁，请稍后重试", 429);
    try {
      return json(
        await planDesign(input.question, input.places[0], input.editing, input.personal, req.signal),
      );
    } catch (e) {
      return fail(safeError(e), 502);
    }
  }
  if (input.action === "analyze") {
    if (limited("analyze" + owner, 10))
      return fail("操作过于频繁，请稍后重试", 429);
    try {
      return json(
        await planAnalysis(
          input.question,
          input.places[0],
          input.personal,
          req.signal,
        ),
      );
    } catch (e) {
      return fail(safeError(e), 502);
    }
  }
  if (input.action === "evolve") {
    if (limited("evolve" + owner, 10))
      return fail("操作过于频繁，请稍后重试", 429);
    try {
      return json(
        await proposeMethod(
          input.question,
          input.places,
          input.methods,
          input.personal,
          req.signal,
        ),
      );
    } catch (e) {
      return fail(safeError(e), 502);
    }
  }
  if (active.has(owner) || active.size >= 10 || limited("run" + owner, 10))
    return fail("研究正在进行或操作过于频繁，请稍后重试", 429);
  if (input.action === "follow") {
    const item = store.read(input.id, owner);
    if (!item?.own) return fail("找不到个人研究", 404);
    if (item.report.turns.length >= 30) return fail("已达 30 轮，请新建研究");
    active.add(owner);
    try {
      await follow(item.report, input.question, input.personal, req.signal);
      if (!store.update(owner, item.report, item.revision))
        return fail("报告已更新，请重新打开", 409);
      return json(item);
    } catch (e) {
      return fail(safeError(e), 502);
    } finally {
      active.delete(owner);
    }
  }
  const routed = schedule(published(), input);
  const { question: query, role, places, personal: profile } = input;
  active.add(owner);
  const abort = new AbortController();
  const signal = AbortSignal.any([req.signal, abort.signal]);
  const body = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (data: unknown) => {
        if (!signal.aborted)
          controller.enqueue(encoder.encode(JSON.stringify(data) + "\n"));
      };
      try {
        send({
          plan: routed.plan.map(({ id, name, version, reason }) => ({
            id,
            name,
            version,
            reason,
          })),
          kind: routed.kind,
          skipped: routed.skipped,
        });
        const report = await research(
          routed,
          { question: query, role, places },
          profile,
          signal,
          (part: Part) => send({ part }),
          (stage: string) => send({ stage }),
        );
        signal.throwIfAborted();
        store.save(owner, report);
        send({ report, own: true, shared: false });
      } catch {
        send({ error: "研究中断，请检查我的研究后再试" });
      } finally {
        active.delete(owner);
        if (!abort.signal.aborted) controller.close();
      }
    },
    cancel() {
      abort.abort();
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
