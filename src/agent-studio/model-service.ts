import { lookup } from "node:dns/promises";
import { BlockList, isIPv4 } from "node:net";
import { request } from "node:https";
import {
  type Connection,
  type Personal,
  preset,
  modelId,
  protocol,
} from "./personal";

const blocked = new BlockList();
for (const [base, mask] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
  ["168.63.129.16", 32],
] as const)
  blocked.addSubnet(base, mask);
export const publicAddress = (ip: string) => isIPv4(ip) && !blocked.check(ip);
const limit = 4 * 1024 * 1024;
class ConnectionError extends Error {}
async function custom(
  url: URL,
  headers: Record<string, string>,
  body: string | undefined,
  signal: AbortSignal,
) {
  const ips = await lookup(url.hostname, { all: true, family: 4 });
  if (!ips.length || ips.some(({ address }) => !publicAddress(address)))
    throw new ConnectionError(
      "仅支持可公开访问的 HTTPS 域名，不能连接内网或本机。",
    );
  // Pin the vetted A record. TLS still verifies the original hostname. Never follow redirects.
  return new Promise<Response>((resolve, reject) => {
    const req = request(
      {
        hostname: ips[0].address,
        servername: url.hostname,
        agent: false,
        path: url.pathname,
        method: body ? "POST" : "GET",
        headers: { ...headers, Host: url.hostname },
        signal,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("error", reject);
        res.on("data", (buf: Buffer) => {
          size += buf.length;
          if (size > limit) res.destroy(new Error("size"));
          else chunks.push(buf);
        });
        res.on("end", () => {
          const status = res.statusCode ?? 502;
          if (status < 200 || status > 599) return reject(new Error("status"));
          resolve(
            new Response(
              [204, 205, 304].includes(status) ? null : Buffer.concat(chunks),
              { status },
            ),
          );
        });
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}
async function json(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return null;
  let size = 0;
  const buffers: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new ConnectionError("接口响应过大，请降低输出上限。");
    }
    buffers.push(value);
  }
  return JSON.parse(Buffer.concat(buffers).toString());
}
async function call(
  p: Connection,
  path: string,
  parent: AbortSignal,
  body?: object,
  seconds = 20,
) {
  const signal = AbortSignal.any([parent, AbortSignal.timeout(seconds * 1000)]);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if ((p.format ?? protocol(p.endpoint)) === "anthropic") {
    headers["x-api-key"] = p.key;
    headers["anthropic-version"] = "2023-06-01";
  } else headers.Authorization = "Bearer " + p.key;
  const content = body ? JSON.stringify(body) : undefined;
  const target = p.endpoint + path;
  try {
    const response = preset(p.endpoint)
      ? await fetch(target, {
          method: body ? "POST" : "GET",
          headers,
          body: content,
          cache: "no-store",
          signal,
          redirect: "error",
        })
      : await custom(new URL(target), headers, content, signal);
    if (!response.ok) {
      const reason = await json(response).catch(() => null);
      throw new ConnectionError(describe(response.status, reason?.error));
    }
    return await json(response);
  } catch (e) {
    if (e instanceof ConnectionError) throw e;
    throw new ConnectionError(
      signal.aborted
        ? "请求已中断或超时，请检查超时设置。"
        : "连接失败或响应格式不符，请核对 HTTPS 地址、协议和网络。",
    );
  }
}
function describe(
  status: number,
  error?: { code?: string; param?: string; message?: string },
) {
  const prefix = "模型接口返回 " + status + "。";
  if (status >= 300 && status < 400)
    return prefix + "不允许重定向，请使用最终 API 地址。";
  if (status === 401 || status === 403)
    return prefix + "请核对个人 API Key、服务商和模型权限。";
  if (status === 402) return prefix + "请检查个人账户余额。";
  if (status === 429) return prefix + "请检查额度或稍后再试。";
  if ([400, 404, 422].includes(status)) {
    const reason = [error?.code, error?.param, error?.message].join(" ");
    if (
      /context_length|maximum context|too many tokens|context window/i.test(
        reason,
      )
    )
      return prefix + "请缩短问题、Skill 或资料片段。";
    if (
      /model.not.found|model.*(exist|unknown|invalid|not found|unavailable)|invalid model|^\s*model\b/i.test(
        reason,
      )
    )
      return prefix + "请核对模型 ID 和访问权限。";
    return prefix + "请核对接口地址、模型 ID 和高级参数。";
  }
  return prefix + "请检查服务状态或稍后再试。";
}
export async function listModels(p: Connection, signal: AbortSignal) {
  const result = await call(p, "/models", signal);
  const ids = new Set<string>();
  if (Array.isArray(result?.data)) {
    for (const item of result.data) {
      const value = modelId.safeParse(item?.id);
      if (value.success && !value.data.includes(p.key)) ids.add(value.data);
      if (ids.size >= 2048) break;
    }
  }
  if (!ids.size) throw new ConnectionError("接口未提供模型列表。");
  return [...ids].sort();
}
// Reasoning output counts against the completion cap. OpenAI suggests reserving about 25k tokens.
// DeepSeek thinks by default unless thinking is disabled. Billing follows actual use.
export const reasoning = (p: Personal) =>
  (p.endpoint === "https://api.openai.com/v1" && /^(o\d|gpt-[5-9])/i.test(p.model)) ||
  (p.endpoint === "https://api.deepseek.com" && p.options?.thinking !== "disabled");
export function messageBody(p: Personal, system: string, user: string) {
  const anthropic = (p.format ?? protocol(p.endpoint)) === "anthropic";
  const o = p.options ?? {};
  const message = { role: "user", content: user };
  const cap = o.maxTokens ?? 1800;
  return {
    model: p.model,
    ...(anthropic
      ? { system, messages: [message] }
      : { messages: [{ role: "system", content: system }, message] }),
    temperature: o.temperature,
    top_p: o.topP,
    ...(p.endpoint === "https://api.openai.com/v1"
      ? { max_completion_tokens: reasoning(p) ? Math.min(32768, cap + 25000) : cap }
      : { max_tokens: reasoning(p) ? Math.min(32768, cap + 25000) : cap }),
    ...(p.endpoint === "https://api.deepseek.com" && o.thinking
      ? { thinking: { type: o.thinking } }
      : {}),
  };
}
export async function complete(
  p: Personal,
  system: string,
  user: string,
  signal: AbortSignal,
) {
  const anthropic = (p.format ?? protocol(p.endpoint)) === "anthropic";
  const result = await call(
    p,
    anthropic ? "/messages" : "/chat/completions",
    signal,
    messageBody(p, system, user),
    p.options?.timeout ?? 90,
  );
  const answer =
    anthropic && Array.isArray(result?.content)
      ? result.content
          .filter((v: { type: string }) => v?.type === "text")
          .map((v: { text: string }) => v.text)
          .join("\n")
      : result?.choices?.[0]?.message?.content;
  if (typeof answer !== "string" || !answer.trim()) {
    const cut =
      result?.choices?.[0]?.finish_reason === "length" ||
      result?.stop_reason === "max_tokens";
    throw new ConnectionError(
      cut
        ? "模型的推理过程用完了输出上限，没有生成正文。请提高输出上限或换用非推理模型。"
        : "模型未返回文本，请检查接口协议或提高输出上限。",
    );
  }
  const used = result.usage;
  const count = used?.total_tokens ?? used?.input_tokens + used?.output_tokens;
  return {
    answer: answer.trim().replaceAll(p.key, "[已隐藏]"),
    tokens: Number.isSafeInteger(count) && count >= 0 ? count : undefined,
  };
}
export const safeError = (e: unknown) =>
  e instanceof ConnectionError ? e.message : "请求失败，请检查模型设置。";
