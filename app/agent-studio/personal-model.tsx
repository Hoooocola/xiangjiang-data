import { useState } from "react";
import {
  personalSchema,
  providers,
  type Personal,
} from "@/src/agent-studio/personal";

export function PersonalModel({
  profile,
  apply,
}: {
  profile: Personal | null;
  apply: (profile: Personal | null) => void;
}) {
  const [endpoint, setEndpoint] = useState(
    profile?.endpoint ?? providers[0][1],
  );
  const [model, setModel] = useState(profile?.model ?? "");
  const deepSeek = endpoint === providers[0][1];
  const [error, setError] = useState("");
  return (
    <form
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        if (deepSeek && /^ds$/i.test(model.trim()))
          return setError("ds 是缩写。请选择下方的 DeepSeek 官方模型 ID。");
        const result = personalSchema.safeParse({
          endpoint,
          model: data.get("model"),
          key:
            data.get("key") ||
            (profile?.endpoint === endpoint ? profile.key : undefined),
        });
        if (!result.success) return setError("请核对模型名称和个人 API Key。");
        apply(result.data);
      }}
    >
      <p>
        使用你自己的模型额度。Key
        仅保留在此页面内存中，刷新或退出即清除。每次调用由训练台转发给所选服务，团队记录只保存问题、资料片段和结果。
      </p>
      <label>
        模型 API
        <select
          value={endpoint}
          name="endpoint"
          onChange={(event) => {
            setEndpoint(event.target.value);
            setModel(
              profile?.endpoint === event.target.value ? profile.model : "",
            );
            setError("");
          }}
        >
          {providers.map(([title, url]) => (
            <option key={url} value={url}>
              {title} · {url}
            </option>
          ))}
        </select>
      </label>
      <label>
        模型名称（API 模型 ID）
        <input
          name="model"
          required
          maxLength={120}
          value={model}
          onChange={(event) => {
            setModel(event.target.value);
            setError("");
          }}
          placeholder="填写服务商提供的模型 ID…"
          spellCheck={false}
        />
      </label>
      {deepSeek && (
        <div className="modelOptions">
          {["deepseek-flash", "deepseek-v4-pro"].map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setModel(id);
                setError("");
              }}
            >
              {id}
            </button>
          ))}
        </div>
      )}
      <label>
        个人 API Key
        <input
          key={endpoint}
          type="password"
          required={!profile || profile.endpoint !== endpoint}
          name="key"
          autoComplete="new-password"
          maxLength={2048}
          placeholder={
            profile?.endpoint === endpoint
              ? "已设置，可输入新 Key 替换…"
              : "粘贴自己的 API Key…"
          }
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="row">
        <button type="button" className="outline" onClick={() => apply(null)}>
          清除并用本地检索
        </button>
        <button className="primary">使用个人模型</button>
      </div>
    </form>
  );
}
