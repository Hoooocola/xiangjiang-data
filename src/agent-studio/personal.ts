import { z } from "zod";

export const providers = [
  ["DeepSeek", "https://api.deepseek.com"],
  ["阿里云百炼", "https://dashscope.aliyuncs.com/compatible-mode/v1"],
  ["Moonshot · Kimi", "https://api.moonshot.cn/v1"],
  ["智谱 GLM", "https://open.bigmodel.cn/api/paas/v4"],
  ["火山方舟 · 豆包", "https://ark.cn-beijing.volces.com/api/v3"],
  ["MiniMax", "https://api.minimaxi.com/v1"],
  ["腾讯混元", "https://api.hunyuan.cloud.tencent.com/v1"],
  ["百度千帆", "https://qianfan.baidubce.com/v2"],
  ["OpenAI", "https://api.openai.com/v1"],
  ["Google Gemini", "https://generativelanguage.googleapis.com/v1beta/openai"],
  ["Anthropic Claude", "https://api.anthropic.com/v1"],
  ["xAI · Grok", "https://api.x.ai/v1"],
  ["Mistral", "https://api.mistral.ai/v1"],
  ["OpenRouter", "https://openrouter.ai/api/v1"],
  ["硅基流动", "https://api.siliconflow.cn/v1"],
  ["Together AI", "https://api.together.xyz/v1"],
  ["Groq", "https://api.groq.com/openai/v1"],
] as const;
export const preset = (endpoint: string) =>
  providers.find(([, url]) => url === endpoint)?.[0];
export const protocol = (endpoint: string) =>
  endpoint === "https://api.anthropic.com/v1" ? "anthropic" : "openai";
export const normalize = (value: string) =>
  value
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/(chat\/completions|messages|models)$/, "");
export const endpointSchema = z
  .string()
  .max(400)
  .transform(normalize)
  .refine((value) => {
    // Accept a public DNS name on standard HTTPS only. Outbound DNS is checked again at connect time.
    if (
      !/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}(?:\/[\w.-]+)*$/i.test(
        value,
      )
    )
      return false;
    try {
      const url = new URL(value);
      return (
        url.origin + url.pathname.replace(/\/$/, "") === value &&
        !/\.(local|localhost|internal|home|lan|invalid|test|onion)$/.test(
          url.hostname,
        )
      );
    } catch {
      return false;
    }
  });
export const modelId = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[a-zA-Z0-9_][a-zA-Z0-9_.:/@+-]*$/);
export const connectionSchema = z.object({
  endpoint: endpointSchema,
  key: z
    .string()
    .trim()
    .min(1)
    .max(2048)
    .regex(/^[!-~]+$/),
  format: z.enum(["openai", "anthropic"]).optional(),
});
export const optionsSchema = z.object({
  temperature: z.number().min(0).max(2).optional(),
  topP: z.number().min(0).max(1).optional(),
  maxTokens: z.number().int().min(1).max(32768).optional(),
  timeout: z.number().int().min(5).max(180).optional(),
  thinking: z.enum(["enabled", "disabled"]).optional(),
});
export const personalSchema = connectionSchema
  .extend({
    model: modelId,
    options: optionsSchema.optional(),
    slot: z.string().uuid().optional(),
  })
  .refine(
    (p) =>
      ![p.model, p.endpoint].some((v) => v.includes(p.key)) &&
      !(p.endpoint === providers[0][1] && /^ds$/i.test(p.model)),
  );
export type Personal = z.infer<typeof personalSchema>;
export type Connection = z.infer<typeof connectionSchema>;
export type Member = {
  id: string;
  name: string;
  admin: boolean;
  grants: string[];
  enabled: boolean;
};
