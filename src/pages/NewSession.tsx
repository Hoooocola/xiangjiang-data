import { useState } from "react";
import { buildSession, DEFAULT_INPUT } from "../mock";
import { Link, navigate, useQuery } from "../router";
import { useStore } from "../store";
import { Btn, Kicker } from "../ui";
import { resolvePlace, type PlaceCandidate } from "../lib/research";

const SCOPES = ["山体 + 山脚", "山脚", "片区"];
const INTENSITIES = ["轻介入", "适度", "积极"];
const BUDGETS = ["快速", "标准", "深入"];
const SUGGESTIONS = ["岳麓山", "鹅羊山", "大王山", "谷山", "黑麋峰"];

export function NewSessionPage() {
  const initial = useQuery("q");
  const [question, setQuestion] = useState(initial ?? DEFAULT_INPUT.question);
  const [place, setPlace] = useState("鹅羊山");
  const [candidate, setCandidate] = useState<PlaceCandidate | null>(null);
  const [candidates, setCandidates] = useState<PlaceCandidate[]>([]);
  const [resolving, setResolving] = useState(false);
  const [placeError, setPlaceError] = useState("");
  const [scope, setScope] = useState(DEFAULT_INPUT.scope);
  const [intensity, setIntensity] = useState(DEFAULT_INPUT.intensity);
  const [budget, setBudget] = useState(DEFAULT_INPUT.budget);
  const [error, setError] = useState("");
  const { create } = useStore();

  const changePlace = (value: string) => {
    setPlace(value);
    setCandidate(null);
    setCandidates([]);
    setPlaceError("");
  };

  const resolve = async () => {
    const q = place.trim();
    if (!q) {
      setPlaceError("先写一个山名。");
      return;
    }
    setResolving(true);
    setPlaceError("");
    try {
      const list = await resolvePlace(q);
      setCandidates(list);
      if (list.length === 1) setCandidate(list[0]);
      if (!list.length) setPlaceError("没有解析到；可以直接按名称继续研究。");
    } catch (reason) {
      setPlaceError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setResolving(false);
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!question.trim()) {
      setError("先写一句具体的研究问题。");
      return;
    }
    if (!place.trim()) {
      setError("先写一个山名。");
      return;
    }
    const session = buildSession({
      question: question.trim(),
      place: candidate?.name ?? place.trim(),
      scope,
      intensity,
      budget,
      placeLat: candidate?.lat,
      placeLon: candidate?.lon,
      placeDistrict: candidate?.district,
      placeVerified: candidate?.verified ?? false,
      placeSource: candidate?.source ?? "manual"
    });
    create(session);
    navigate("/s/" + session.id);
  };

  return (
    <div className="new-page">
      <aside className="new-aside">
        <Kicker>NEW RESEARCH / 003</Kicker>
        <h1>先问一个<br /><em>具体的问题。</em></h1>
        <p className="lede">
          A3 支持长沙任意一座山：先解析地名，再创建研究。约束与连接接 DeepSeek 联网检索，综合建议也会基于真实证据卡重写。
        </p>
        <ul className="new-notes">
          <li><span>01</span>问题越具体，任务板越窄。</li>
          <li><span>02</span>先定范围与强度，再谈业态。</li>
          <li><span>03</span>没有来源的数据，会进缺口表。</li>
        </ul>
        <Link to="/" className="back-link">← 返回研究台</Link>
      </aside>

      <form className="new-form" onSubmit={submit}>
        <label className="field">
          <span>研究问题</span>
          <textarea rows={4} value={question} onChange={(event) => setQuestion(event.target.value)} />
        </label>

        <div className="field">
          <span>地点</span>
          <div className="place-row">
            <input
              value={place}
              onChange={(event) => changePlace(event.target.value)}
              placeholder="例如：岳麓山、大王山、黑麋峰"
            />
            <button type="button" className="btn small" onClick={resolve} disabled={resolving}>
              {resolving ? "解析中…" : "解析地点"}
            </button>
          </div>
          <div className="place-suggestions">
            {SUGGESTIONS.map((item) => (
              <button key={item} type="button" className="place-suggestion" onClick={() => changePlace(item)}>
                {item}
              </button>
            ))}
          </div>
          <small>任意山名都可以；找不到坐标也能按名称研究，结论会标明“地点未校核”。</small>
          {placeError ? <p className="form-error">{placeError}</p> : null}
          {candidates.length ? (
            <div className="place-candidates">
              {candidates.map((item) => (
                <button
                  key={item.name + (item.district ?? "")}
                  type="button"
                  className={"place-candidate " + (candidate?.name === item.name ? "on" : "")}
                  onClick={() => setCandidate(item)}
                >
                  <div>
                    <b>{item.name}</b>
                    <span>{item.district || "区县未解析"}</span>
                  </div>
                  <em>{item.lat != null && item.lon != null ? item.lat.toFixed(3) + ", " + item.lon.toFixed(3) : "无坐标"}</em>
                  <small>{item.verified ? "已校核" : "未校核"}</small>
                </button>
              ))}
            </div>
          ) : null}
          {candidate ? (
            <div className="place-selected">
              <span className={"dot " + (candidate.verified ? "ok" : "")} />
              <b>{candidate.name}</b>
              <span>{candidate.district || "区县未解析"}</span>
              <span>{candidate.lat != null && candidate.lon != null ? candidate.lat.toFixed(3) + "N, " + candidate.lon.toFixed(3) + "E" : "无坐标"}</span>
              <em>{candidate.verified ? "已校核" : "未校核"}</em>
            </div>
          ) : null}
        </div>

        <div className="field-block">
          <span className="field-label">范围</span>
          <div className="choice-row">
            {SCOPES.map((item) => (
              <button key={item} type="button" className={"choice " + (scope === item ? "on" : "")} onClick={() => setScope(item)}>
                <b>{item}</b>
                <span>{item === "山体 + 山脚" ? "山体边界与山脚公园" : item === "山脚" ? "只看公园与入口" : "含周边街区与江岸"}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="field-block">
          <span className="field-label">强度</span>
          <div className="choice-row">
            {INTENSITIES.map((item) => (
              <button key={item} type="button" className={"choice " + (intensity === item ? "on" : "")} onClick={() => setIntensity(item)}>
                <b>{item}</b>
                <span>{item === "轻介入" ? "步道、标识、观景点" : item === "适度" ? "公园、驿站、社区服务" : "新业态、新建设"}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="field-block">
          <span className="field-label">预算</span>
          <div className="choice-row">
            {BUDGETS.map((item) => (
              <button key={item} type="button" className={"choice " + (budget === item ? "on" : "")} onClick={() => setBudget(item)}>
                <b>{item}</b>
                <span>{item === "快速" ? "1 轮桌面检索" : item === "标准" ? "5 组任务 + 审校" : "多轮补采 + 田野"}</span>
              </button>
            ))}
          </div>
        </div>

        {error ? <p className="form-error">{error}</p> : null}

        <div className="submit-row">
          <span className="submit-note">A3 · 任意山 · 真实检索 + 真实综合</span>
          <Btn variant="primary" type="submit">创建研究 →</Btn>
        </div>
      </form>
    </div>
  );
}
