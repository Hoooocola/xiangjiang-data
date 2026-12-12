import { z } from "zod";

export const providers = [
  ["DeepSeek", "https://api.deepseek.com"],
  ["OpenAI", "https://api.openai.com/v1"],
  ["OpenRouter", "https://openrouter.ai/api/v1"],
  ["阿里云百炼", "https://dashscope.aliyuncs.com/compatible-mode/v1"],
  ["硅基流动", "https://api.siliconflow.cn/v1"],
  ["Moonshot", "https://api.moonshot.cn/v1"],
] as const;
export const personalSchema = z
  .object({
    endpoint: z
      .string()
      .trim()
      .transform((value) => value.replace(/\/(chat\/completions)?$/, ""))
      .refine((value) => providers.some(([, url]) => url === value)),
    model: z.string().trim().min(1).max(120),
    key: z
      .string()
      .trim()
      .min(1)
      .max(2048)
      .regex(/^[!-~]+$/),
  })
  .refine((value) => !value.model.includes(value.key));
export type Personal = z.infer<typeof personalSchema>;
export type Member = {
  id: string;
  name: string;
  admin: boolean;
  grants: string[];
  enabled: boolean;
};
