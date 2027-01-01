// Suggestions are not an entitlement check. The provider's live list supersedes them.
const common: Record<string, string[]> = {
  DeepSeek: ["deepseek-flash", "deepseek-v4-pro"],
  阿里云百炼: ["qwen3.8-flash", "qwen3.7-plus", "qwen4-max"],
  "Moonshot · Kimi": ["kimi-k3.1-pro", "kimi-k3.1-pro-highspeed"],
  "智谱 GLM": ["glm-5.3-flash", "glm-5.4"],
  OpenAI: ["gpt-6.3-astra", "gpt-6.2-sol", "gpt-6-luna", "gpt-5.4-mini"],
  "Anthropic Claude": ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"],
  "xAI · Grok": ["grok-4.7"],
};
const captions: Record<string, string> = {
  "deepseek-flash": "Flash · 快速",
  "deepseek-v4-pro": "Pro · 专业",
  "gpt-6.3-astra": "GPT-6.3 Astra · 最新旗舰",
  "gpt-6.2-sol": "GPT-6.2 Sol",
  "gpt-6-luna": "GPT-6 Luna",
};
const nonText = /embed|tts|whisper|transcribe|dall-e|image|audio|realtime|moderation|sora|speech|rerank|^(babbage|davinci)/i;
export const textModels = (ids: string[], preferred: string[] = []) => {
  const usable = ids.filter((id) => !nonText.test(id));
  return [...preferred.filter((id) => usable.includes(id)), ...usable.filter((id) => !preferred.includes(id))];
};
export type Model = { endpoint: string; model: string; key: string };
type Connection = Pick<Model, "endpoint" | "key">;
export function modelPicker(
  form: HTMLFormElement,
  saved: Model | undefined,
  load: (connection: Connection) => Promise<string[]>,
) {
  const endpoint = form.querySelector<HTMLSelectElement>("[name=endpoint]")!;
  const secret = form.querySelector<HTMLInputElement>("[name=key]")!;
  const picker = form.querySelector<HTMLSelectElement>("[name=picker]")!;
  const custom = form.querySelector<HTMLInputElement>("[name=model]")!;
  const filter = form.querySelector<HTMLInputElement>("[type=search]")!;
  const info = form.querySelector<HTMLElement>("[role=status]")!;
  const refresh = form.querySelector<HTMLButtonElement>("[data-read]")!;
  const customOption = "~";
  let live: string[] | undefined;
  let generation = 0;
  const provider = () => endpoint.selectedOptions[0].textContent || "";
  const suggestions = () => common[provider()] || [];
  const storedKey = () => (saved?.endpoint === endpoint.value ? saved.key : "");
  const key = () => secret.value.trim() || storedKey();
  const model = () => (picker.value === customOption ? custom.value.trim() : picker.value);
  function describe() {
    const error = form.parentElement?.querySelector('[role="alert"]');
    if (error) error.textContent = "";
    const manual = picker.value === customOption;
    custom.hidden = !manual;
    custom.required = manual;
    const chosen = model();
    info.textContent = live
      ? live.includes(chosen)
        ? "列表中已找到此 ID。尚未测试对话权限。"
        : "已读取 " + live.length + " 个型号，请选择支持文本对话的模型。"
      : manual
        ? "请使用服务商控制台提供的完整模型 ID。"
        : suggestions().length
          ? "常用型号，尚未核对账号权限。"
          : "填写 Key 后读取列表，或选择自定义。";
  }
  function fill(value: string, manual = false) {
    const ids = live ?? suggestions();
    const query = filter.value.trim().toLowerCase();
    picker.replaceChildren(new Option(query ? "选择匹配型号" : "请选择模型", ""));
    const group = document.createElement("optgroup");
    group.label = live ? "服务商返回的型号" : "常用型号";
    for (const id of ids) {
      if (query && !id.toLowerCase().includes(query)) continue;
      const name = Object.hasOwn(captions, id) ? captions[id] + "  /  " + id : id;
      group.append(new Option(name, id));
    }
    if (group.childElementCount) picker.append(group);
    else if (query) picker.add(new Option("没有匹配结果", ""));
    picker.add(new Option("自定义模型 ID…", customOption));
    if (manual || (!query && value && !ids.includes(value))) {
      picker.value = customOption;
      custom.value = value;
    } else picker.value = Array.from(picker.options).some((o) => o.value === value) ? value : "";
    describe();
  }
  function invalidate() {
    generation++;
    live = undefined;
    filter.hidden = true;
    filter.value = "";
    refresh.disabled = false;
    refresh.textContent = "读取模型列表";
  }
  function change(initial = false) {
    invalidate();
    secret.value = "";
    custom.value = "";
    secret.required = !storedKey();
    secret.placeholder = storedKey() ? "已配置，留空沿用本次 Key" : "粘贴此服务商的 API Key";
    const last = initial && saved?.endpoint === endpoint.value ? saved.model : "";
    fill(last || (provider() === "DeepSeek" ? "deepseek-flash" : ""));
  }
  endpoint.onchange = () => change();
  secret.oninput = () => {
    const value = model(),
      manual = picker.value === customOption;
    invalidate();
    fill(value, manual);
  };
  secret.onchange = () => {
    if (secret.value.trim() && !live && !refresh.disabled) refresh.click();
  };
  picker.onchange = () => {
    describe();
    if (!custom.hidden) custom.focus();
  };
  custom.oninput = describe;
  filter.oninput = () => fill("");
  filter.onkeydown = (event) => {
    if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      picker.focus();
    }
  };
  refresh.onclick = async () => {
    if (!key()) {
      info.textContent = "请先填写个人 API Key。";
      secret.focus();
      return;
    }
    const current = ++generation;
    refresh.disabled = true;
    refresh.textContent = "正在读取…";
    info.textContent = "正在向服务商查询型号…";
    try {
      const ids = textModels(await load({ endpoint: endpoint.value, key: key() }), suggestions());
      if (current !== generation || !form.isConnected) return;
      const last = model();
      live = ids;
      filter.value = "";
      filter.hidden = ids.length < 12;
      fill(ids.includes(last) ? last : "");
      if (!ids.includes(last) && last) info.textContent = "列表中未找到之前的 ID，请重新选择。";
    } catch (e) {
      if (current !== generation || !form.isConnected) return;
      info.textContent = (e instanceof Error ? e.message : "读取失败。") + " 可重试或使用自定义 ID。";
    } finally {
      if (current === generation) {
        refresh.disabled = false;
        refresh.textContent = "重新读取";
      }
    }
  };
  change(true);
  return () => {
    const id = model();
    if (!/^[!-~]{1,2048}$/.test(key())) throw Error("请核对个人 API Key，不能包含空格或换行。");
    if (!/^[a-zA-Z0-9_][a-zA-Z0-9_.:/@+-]{0,159}$/.test(id) || id.includes(key()))
      throw Error("请从列表选择模型，或填写完整的模型 ID。");
    if (provider() === "DeepSeek" && /^(ds|flash|pro|v4-pro)$/i.test(id))
      throw Error("请从列表选择 Flash 或 Pro，不能只填写简称。");
    return { endpoint: endpoint.value, key: key(), model: id };
  };
}
