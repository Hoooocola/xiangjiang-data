import { useRef, useState } from "react";
import {
  ArrowUp,
  Check,
  ChevronDown,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  Copy,
  Columns2,
} from "lucide-react";
import {
  providers,
  preset,
  protocol,
  normalize,
  personalSchema,
  connectionSchema,
  type Personal,
} from "@/src/agent-studio/personal";
import { title, host, type Entry, type ModelLibrary } from "./model-library";

type Props = {
  library: ModelLibrary;
  agent: string;
  name: string;
  active: string[];
  select: (slots: string[]) => void;
};
function matches(p: Entry, q: string) {
  return [title(p), p.model, host(p)]
    .join(" ")
    .toLowerCase()
    .includes(q.trim().toLowerCase());
}
export function SwitchModel({
  library,
  active,
  select,
  open,
  busy,
  caption,
}: Pick<Props, "library" | "active" | "select"> & {
  open: (add: boolean) => void;
  busy: boolean;
  caption: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [q, search] = useState("");
  const [multi, compare] = useState(false);
  const [pending, set] = useState<string[]>([]);
  function choose(slots: string[]) {
    select(slots);
    ref.current?.close();
  }
  function manage(add: boolean) {
    ref.current?.close();
    open(add);
  }
  return (
    <>
      <button
        disabled={busy}
        className="provider"
        title="个人模型"
        aria-label={"切换模型 · " + caption}
        onClick={() => {
          search("");
          compare(active.length > 1);
          set(active);
          ref.current?.showModal();
        }}
      >
        <span>{caption}</span>
        <ChevronDown />
      </button>
      <dialog
        ref={ref}
        aria-label="切换模型"
        className="modelQuick"
        onClick={(e) => {
          if (e.target === e.currentTarget) ref.current?.close();
        }}
      >
        <div className="quickBody">
          <input
            type="search"
            aria-label="搜索模型"
            placeholder="搜索模型或服务商…"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <div className="row switchTop">
            <b>{multi ? "勾选 2–3 个模型" : "我的模型"}</b>
            <button
              aria-pressed={multi}
              onClick={() => {
                compare(!multi);
                set(active);
              }}
            >
              <Columns2 />
              {multi ? "单模型" : "多模型对比"}
            </button>
          </div>
          <div className="quickList">
            {!multi && (
              <button onClick={() => choose([])}>
                本地检索{!active.length && <Check />}
              </button>
            )}
            {library.items
              .filter((p) => matches(p, q))
              .map((p) => {
                const selected = (multi ? pending : active).includes(p.slot);
                return (
                  <button
                    key={p.slot}
                    aria-pressed={selected}
                    disabled={multi && !selected && pending.length >= 3}
                    onClick={() => {
                      if (!p.key) return manage(false);
                      if (multi)
                        set(
                          selected
                            ? pending.filter((s) => s !== p.slot)
                            : [...pending, p.slot],
                        );
                      else choose([p.slot]);
                    }}
                  >
                    <span>
                      {title(p)}
                      <small>
                        {host(p)}
                        {!p.key ? " · 待填 Key" : ""}
                      </small>
                    </span>
                    {selected && <Check />}
                  </button>
                );
              })}
          </div>
          {multi && (
            <button
              className="primary wide"
              disabled={
                pending.length < 2 ||
                pending.some(
                  (id) => !library.items.find((p) => p.slot === id)?.key,
                )
              }
              onClick={() => choose(pending)}
            >
              使用 {pending.length} 个模型对比
            </button>
          )}
          <div className="row quickEnd">
            <button onClick={() => manage(false)}>
              <Settings2 />
              管理模型
            </button>
            <button onClick={() => manage(true)}>
              <Plus />
              添加模型
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
export function PersonalModel(
  props: Props & { add: boolean; close: () => void },
) {
  const { library, agent, name, active, select, close } = props;
  const { items, defaults, update } = library;
  const [form, edit] = useState<{ entry?: Entry; copy?: boolean } | null>(
    props.add ? {} : null,
  );
  const [q, search] = useState("");
  function setDefault(scope: string, value: string) {
    const next = { ...defaults };
    if (value) next[scope] = value;
    else delete next[scope];
    update({ defaults: next });
    const slot = next[agent] ?? next.all;
    select(slot && slot !== "local" ? [slot] : []);
  }
  if (form)
    return (
      <ModelForm
        {...props}
        {...form}
        cancel={() => edit(null)}
        save={(entry) => {
          const old = form.copy ? undefined : form.entry;
          const list = old
            ? items.map((item) => (item.slot === old.slot ? entry : item))
            : [...items, entry];
          update({ items: list });
          if (!old || !active.length) select([entry.slot]);
          search("");
          edit(null);
        }}
      />
    );
  return (
    <div className="modelHub">
      <div className="row catalogTools">
        <input
          type="search"
          placeholder="搜索模型或服务商…"
          aria-label="搜索个人模型"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <button className="primary" onClick={() => edit({})}>
          <Plus />
          添加模型
        </button>
      </div>
      <div className="catalog">
        {!items.length && (
          <div className="noModel">
            <b>从第一个模型开始</b>
            <p>添加服务商和个人 Key，或使用自定义接口。随时可切回本地检索。</p>
          </div>
        )}
        {items.length > 0 && !items.some((p) => matches(p, q)) && (
          <p>未找到匹配的模型。</p>
        )}
        {items.map(
          (p, i) =>
            matches(p, q) && (
              <div className="catalogRow" key={p.slot}>
                <button
                  className="modelIdentity"
                  aria-pressed={active.includes(p.slot)}
                  onClick={() => {
                    if (!p.key) return edit({ entry: p });
                    select([p.slot]);
                    close();
                  }}
                >
                  <span className="radioDot" />
                  <span>
                    {title(p)}
                    <small>
                      {host(p)}
                      {p.label ? " · " + p.model : ""}
                    </small>
                  </span>
                </button>
                <button
                  className="modelStatus"
                  onClick={() => edit({ entry: p })}
                >
                  {!p.key ? "填写 Key" : p.verified ? "已验证" : "未验证"}
                </button>
                <div className="tools">
                  <button
                    title="上移"
                    aria-label={"上移 " + title(p)}
                    disabled={!i}
                    onClick={() => {
                      const list = [...items];
                      list.splice(i, 1);
                      list.splice(i - 1, 0, p);
                      update({ items: list });
                    }}
                  >
                    <ArrowUp />
                  </button>
                  <button
                    title="复用连接添加模型"
                    aria-label={"复用 " + title(p)}
                    onClick={() => edit({ entry: p, copy: true })}
                  >
                    <Copy />
                  </button>
                  <button
                    title="编辑"
                    aria-label={"编辑 " + title(p)}
                    onClick={() => edit({ entry: p })}
                  >
                    <Pencil />
                  </button>
                  <button
                    title="删除"
                    aria-label={"删除 " + title(p)}
                    onClick={() => {
                      if (
                        !confirm(
                          "移除「" +
                            title(p) +
                            "」的个人配置？团队记录会保留。",
                        )
                      )
                        return;
                      update({
                        items: items.filter((item) => item !== p),
                        defaults: Object.fromEntries(
                          Object.entries(defaults).filter(
                            ([, id]) => id !== p.slot,
                          ),
                        ),
                      });
                      if (active.includes(p.slot)) select([]);
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              </div>
            ),
        )}
      </div>
      <div className="defaultGrid">
        {[
          ["all", "个人默认"],
          [agent, name + " Agent 默认"],
        ].map(([id, label]) => (
          <label key={id}>
            {label}
            <select
              value={defaults[id] ?? ""}
              onChange={(e) => setDefault(id, e.target.value)}
            >
              <option value="">
                {id === "all" ? "本地检索" : "跟随个人默认"}
              </option>
              {id !== "all" && <option value="local">本地检索</option>}
              {items.map((p) => (
                <option key={p.slot} value={p.slot}>
                  {title(p)} · {host(p)}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <label className="memory">
        <input
          type="checkbox"
          checked={library.remember}
          onChange={(e) => update({ remember: e.target.checked })}
        />
        在本机记住名称、地址、参数及默认项
      </label>
      <p>
        个人 Key 仅保留在本页内存，刷新或退出即清除。训练台会将问题、Skill
        和命中资料发给所选服务，按个人额度计费。团队可见问题、命中片段、模型 ID
        和结果。
      </p>
      {library.warning && <p role="alert">{library.warning}</p>}
      <div className="row">
        <button
          className="outline"
          onClick={() => {
            update({
              items: items.map((p) => ({ ...p, key: "", verified: false })),
            });
            select([]);
            close();
          }}
        >
          清除 Key 并用本地检索
        </button>
        <button className="primary" onClick={close}>
          完成
        </button>
      </div>
    </div>
  );
}

function ModelForm({
  entry,
  copy,
  library,
  agent,
  cancel,
  save,
}: Props & {
  entry?: Entry;
  copy?: boolean;
  cancel: () => void;
  save: (p: Entry) => void;
}) {
  const [provider, change] = useState<string>(
    entry
      ? preset(entry.endpoint)
        ? entry.endpoint
        : "custom"
      : providers[0][1],
  );
  const [address, setAddress] = useState(entry?.endpoint ?? "");
  const custom = provider === "custom";
  const endpoint = custom ? normalize(address) : provider;
  const [format, setFormat] = useState(entry?.format ?? "openai");
  const api = custom ? format : protocol(provider);
  const [reuse, setReuse] = useState(entry?.key ?? "");
  const [typed, typeKey] = useState("");
  const key = typed || reuse;
  const [model, setModel] = useState(copy ? "" : (entry?.model ?? ""));
  const [label, setLabel] = useState(copy ? "" : (entry?.label ?? ""));
  const [options, setOptions] = useState<NonNullable<Personal["options"]>>(
    entry?.options ?? {},
  );
  const [models, list] = useState<string[]>([]);
  const [busy, work] = useState("");
  const [message, notify] = useState("");
  const [error, fail] = useState("");
  const [verified, verify] = useState(!!entry?.verified && !copy);
  const [auto, toggle] = useState(false);
  const [search, filter] = useState("");
  const reusable = library.items.filter(
    (p) =>
      p.endpoint === endpoint &&
      (p.format ?? protocol(p.endpoint)) === api &&
      p.key,
  );
  function reset(clearKey: boolean) {
    if (clearKey) {
      setReuse("");
      typeKey("");
      setModel("");
      setOptions({});
      toggle(false);
    }
    verify(false);
    list([]);
    notify("");
    fail("");
    filter("");
  }
  function config() {
    const parsed = personalSchema.safeParse({
      endpoint,
      key,
      model,
      options,
      format: api,
    });
    if (
      !parsed.success ||
      !key.trim() ||
      label.includes(key.trim()) ||
      library.items.some(
        (item) =>
          item.key &&
          [model, label, endpoint].some((field) => field.includes(item.key)),
      )
    ) {
      fail(
        /^ds$/i.test(model)
          ? "ds 是缩写，请使用服务商提供的模型 ID。"
          : "请检查 HTTPS 地址、模型 ID、个人 Key 和参数范围。",
      );
      return;
    }
    return parsed.data;
  }
  async function check(action: "models" | "probe") {
    if (busy) return;
    fail("");
    notify("");
    const connection = connectionSchema.safeParse({
      endpoint,
      key,
      format: api,
    });
    if (!connection.success) return fail("请核对 HTTPS 地址和个人 Key。");
    const personal = action === "probe" ? config() : undefined;
    if (action === "probe" && !personal) return;
    if (
      action === "probe" &&
      !confirm(
        "将向 " +
          new URL(endpoint).hostname +
          " 发送一次简短测试，可能产生费用。不会发送团队资料。继续吗？",
      )
    )
      return;
    work(action);
    try {
      const res = await fetch("/agent-studio/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: agent,
          account: library.account,
          action,
          ...(personal ? { personal } : { connection: connection.data }),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || "请求失败");
      if (action === "models") {
        list(data.models);
        notify(
          "获取到 " + data.models.length + " 个模型，请选择支持文本对话的 ID。",
        );
      } else {
        verify(true);
        notify("连接成功，模型已返回文本。");
      }
    } catch (e) {
      if (action === "probe") verify(false);
      fail(
        (e instanceof Error ? e.message : "连接失败") +
          (action === "models" ? " 支持手动填写模型 ID。" : ""),
      );
    } finally {
      work("");
    }
  }
  const editing = entry && !copy;
  return (
    <form
      autoComplete="off"
      className="modelHub"
      onSubmit={(e) => {
        e.preventDefault();
        const p = config();
        if (!p || busy) return;
        if (
          library.items.some(
            (item) =>
              item.slot !== (editing ? entry.slot : "") &&
              item.endpoint === p.endpoint &&
              item.model === p.model &&
              item.key === p.key,
          )
        )
          return fail("此连接已添加相同模型。");
        save({
          ...p,
          slot: editing ? entry.slot : crypto.randomUUID(),
          label: label.trim(),
          verified,
        });
      }}
    >
      <fieldset disabled={!!busy}>
        <div className="row">
          <b>{editing ? "编辑模型" : copy ? "复用连接" : "添加模型"}</b>
          <button type="button" onClick={cancel}>
            返回模型库
          </button>
        </div>
        <label>
          服务商
          <select
            value={provider}
            onChange={(e) => {
              reset(true);
              change(e.target.value);
              setAddress("");
              setFormat("openai");
            }}
          >
            {providers.map(([name, url]) => (
              <option key={url} value={url}>
                {name}
              </option>
            ))}
            <option value="custom">自定义 API</option>
          </select>
        </label>
        {custom ? (
          <>
            <label>
              接口协议
              <select
                value={format}
                onChange={(e) => {
                  reset(true);
                  setFormat(e.target.value as typeof format);
                }}
              >
                <option value="openai">OpenAI Chat Completions</option>
                <option value="anthropic">Anthropic Messages</option>
              </select>
            </label>
            <label>
              Base URL
              <input
                required
                type="url"
                maxLength={400}
                value={address}
                onChange={(e) => {
                  reset(true);
                  setAddress(e.target.value);
                }}
                placeholder="https://api.example.com/v1"
              />
            </label>
            <p>
              仅填写可信的公网 HTTPS 地址。该服务能收到你的
              Key、问题、规则和命中资料。请勿在地址中包含密钥。
            </p>
          </>
        ) : (
          <small>{endpoint}</small>
        )}
        <label>
          个人 API Key
          <input
            type="password"
            required={!reuse}
            name="key"
            value={typed}
            autoComplete="new-password"
            onChange={(e) => {
              reset(false);
              typeKey(e.target.value);
            }}
            onBlur={() => {
              if (auto && key && !models.length && !custom)
                void check("models");
            }}
            placeholder={
              reuse ? "已复用当前连接，输入新 Key 可替换" : "粘贴自己的 API Key"
            }
            maxLength={2048}
          />
        </label>
        {!key && reusable.length > 0 && (
          <div className="modelOptions">
            {reusable.map((p) => (
              <button
                type="button"
                key={p.slot}
                onClick={() => {
                  reset(false);
                  setReuse(p.key);
                }}
              >
                复用 {title(p)} 的 Key
              </button>
            ))}
          </div>
        )}
        <div className="row fetchLine">
          {!custom ? (
            <label className="memory">
              <input
                type="checkbox"
                checked={auto}
                onChange={(e) => {
                  toggle(e.target.checked);
                  if (e.target.checked && key) void check("models");
                }}
              />
              填好 Key 自动获取
            </label>
          ) : (
            <small>支持兼容的 /models 接口</small>
          )}
          <button
            className="outline"
            type="button"
            disabled={!key}
            onClick={() => check("models")}
          >
            {busy === "models" ? "正在获取…" : "获取模型列表"}
          </button>
        </div>
        {models.length > 0 && (
          <>
            <input
              type="search"
              aria-label="筛选模型 ID"
              placeholder="筛选返回的模型…"
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
            <div className="idList">
              {models
                .filter((id) => id.toLowerCase().includes(search.toLowerCase()))
                .map((id) => (
                  <button
                    key={id}
                    aria-pressed={model === id}
                    type="button"
                    onClick={() => {
                      setModel(id);
                      verify(false);
                      notify("");
                      fail("");
                    }}
                  >
                    {id}
                  </button>
                ))}
            </div>
          </>
        )}
        <label>
          模型 ID
          <input
            name="model"
            required
            maxLength={160}
            value={model}
            onChange={(e) => {
              setModel(e.target.value);
              verify(false);
              notify("");
              fail("");
            }}
            placeholder="可手动输入服务商提供的模型 ID"
            spellCheck={false}
          />
        </label>
        {provider === providers[0][1] && !models.length && (
          <div className="modelOptions">
            {["deepseek-flash", "deepseek-v4-pro"].map((id) => (
              <button
                type="button"
                key={id}
                onClick={() => {
                  setModel(id);
                  verify(false);
                  notify("");
                  fail("");
                }}
              >
                {id}
              </button>
            ))}
          </div>
        )}
        <label>
          昵称（选填）
          <input
            maxLength={60}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="留空时显示模型 ID"
          />
        </label>
        <details>
          <summary>高级参数</summary>
          <small>
            留空使用默认值。参数支持取决于模型，建议温度和 Top P 只改一项。
          </small>
          <div className="defaultGrid">
            {(
              [
                [
                  "temperature",
                  "温度",
                  0,
                  api === "anthropic" ? 1 : 2,
                  0.01,
                  "服务商默认",
                ],
                ["topP", "Top P", 0, 1, 0.01, "服务商默认"],
                ["maxTokens", "最大输出 Token", 1, 32768, 1, "1800"],
                ["timeout", "超时（秒）", 5, 180, 1, "90"],
              ] as const
            ).map(([field, text, min, max, step, placeholder]) => (
              <label key={field}>
                {text}
                <input
                  type="number"
                  min={min}
                  max={max}
                  step={step}
                  value={options[field] ?? ""}
                  placeholder={placeholder}
                  onChange={(e) => {
                    verify(false);
                    notify("");
                    setOptions({
                      ...options,
                      [field]:
                        e.target.value === ""
                          ? undefined
                          : Number(e.target.value),
                    });
                  }}
                />
              </label>
            ))}
          </div>
          {provider === providers[0][1] && (
            <label>
              深度思考
              <select
                value={options.thinking ?? ""}
                onChange={(e) => {
                  verify(false);
                  notify("");
                  setOptions({
                    ...options,
                    thinking: (e.target.value ||
                      undefined) as typeof options.thinking,
                  });
                }}
              >
                <option value="">模型默认</option>
                <option value="enabled">开启</option>
                <option value="disabled">关闭</option>
              </select>
            </label>
          )}
        </details>
        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
        <div className="row">
          <button
            type="button"
            className="outline"
            disabled={!key || !model}
            onClick={() => check("probe")}
          >
            {busy === "probe" ? "正在测试…" : "测试连接"}
          </button>
          <button className="primary">
            {editing ? "保存修改" : "添加并使用"}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
