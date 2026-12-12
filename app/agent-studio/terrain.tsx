import { useRef, useState, useEffect, type ReactNode } from "react";
import { useDay } from "./theme";
import {
  Landmark,
  Footprints,
  Armchair,
  Waves,
  MapPin,
  Mountain,
  Plus,
  Minus,
  X,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import Image from "next/image";
import { fixtures } from "./demo";
import type { Run, Config } from "@/src/agent-studio/training";
import type { mountScene } from "./scene";

const symbols = [Landmark, Footprints, Armchair, Waves];
export function Terrain({
  demo,
  run,
  card,
  pick,
  draft,
  insert,
  working,
  agent,
  busy,
}: {
  demo: boolean;
  run?: Run;
  card: number;
  pick: (i: number) => void;
  draft: Config;
  insert: (s: string) => void;
  working: boolean;
  agent: string;
  busy: boolean;
}) {
  const container = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const day = useDay();
  const api = useRef<ReturnType<typeof mountScene> | null>(null);
  const [fallback, setFallback] = useState(false);
  const [original, read] = useState("");
  const reading = !!original && original === run?.id + ":" + card;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let gone = false;
    import("./scene")
      .then(({ mountScene }) => {
        if (gone) return;
        api.current = mountScene(
          canvas.current!,
          container.current!,
          container.current!.closest('[data-theme="light"]') !== null,
        );
        setReady(true);
      })
      .catch(() => {
        if (!gone) setFallback(true);
      });
    return () => {
      gone = true;
      api.current?.dispose();
      api.current = null;
    };
  }, []); // Color changes update uniforms without recreating the camera.
  useEffect(() => {
    api.current?.theme(day);
  }, [ready, day]);
  useEffect(() => {
    api.current?.scan(working);
  }, [ready, working]);
  useEffect(() => {
    api.current?.render();
  });
  const hits = run?.hits ?? [];
  const hit = hits[card];
  const known = (i: number) =>
    demo && agent === "resources"
      ? fixtures.findIndex(
          (f) =>
            f.title === hits[i]?.title && hits[i]?.excerpt.endsWith(f.excerpt),
        )
      : -1;
  const active = known(card);
  const rule = active >= 0 ? fixtures[active].rule : "";
  const entry = draft.knowledge.find(
    (m) => m.title === hit?.title && m.body.includes(hit.excerpt),
  );
  const selected = active >= 0 ? fixtures[active].excerpt : hit?.excerpt;
  const Icon = symbols[active] ?? MapPin;
  const go = (i: number) => {
    read("");
    pick(i);
  };
  return (
    <div className={"geo " + (fallback ? "flat" : "")} ref={container}>
      <canvas ref={canvas} aria-label="示意地形，拖动旋转，滚轮缩放" />
      {fallback && (
        <div className="noGl">此设备无法显示三维地形，已切换到资料视图</div>
      )}
      <svg className="leader" aria-hidden>
        <path />
      </svg>
      <div className="summit" data-anchor="4">
        <Mountain />
        {demo && agent === "resources" ? "大王山" : "示意地形"}
        <small>
          {demo && agent === "resources" ? "示意地形" : "无实测坐标"}
        </small>
      </div>
      {hits.map((h, i) => {
        const n = known(i);
        if (n < 0) return null;
        const Symbol = symbols[n];
        return (
          <div
            className={"anchor pos" + n + (card === i ? " active" : "")}
            key={n}
            data-anchor={n}
          >
            <button
              title={h.title}
              aria-label={h.title}
              onClick={() => go(i === card ? -1 : i)}
            >
              {card === i ? (
                <MapPin />
              ) : (
                <>
                  <Symbol />
                  {h.title}
                </>
              )}
            </button>
          </div>
        );
      })}
      {hit && (
        <section
          className={"evidence " + (active === 1 ? "hasPhoto" : "")}
          aria-label="资料片段"
          key={run?.id + ":" + card}
        >
          <div className="evtop">
            <Icon />
            <strong>{hit.title}</strong>
            <div className="grow" />
            <button
              aria-label="上一段"
              title="上一段"
              onClick={() => go((card + hits.length - 1) % hits.length)}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="下一段"
              title="下一段"
              onClick={() => go((card + 1) % hits.length)}
            >
              <ChevronRight />
            </button>
            <button aria-label="关闭资料" onClick={() => go(-1)}>
              <X />
            </button>
          </div>
          {active === 1 && (
            <Image
              src="/trail-demo.png"
              width={720}
              height={240}
              alt="AI 生成的步道示意图"
              priority
            />
          )}
          <small>
            {active >= 0 ? "示例资料" : "未定位 · 命中片段"}　
            {String(card + 1).padStart(2, "0")} /{" "}
            {String(hits.length).padStart(2, "0")}
          </small>
          <div className="quotation">
            {reading ? (
              entry?.body || hit.excerpt
            ) : active === 1 ? (
              <>
                “现有材料提到步道入口，<mark>开放时段待核实</mark>。”
              </>
            ) : (
              selected
            )}
          </div>
          <div className="evfoot">
            {hit.url ? (
              <a target="_blank" rel="noreferrer" href={hit.url}>
                查看原文 <ArrowUpRight />
              </a>
            ) : entry ? (
              <button onClick={() => read(reading ? "" : run?.id + ":" + card)}>
                {reading ? "收起原文" : "查看原文"} <ArrowUpRight />
              </button>
            ) : (
              <span>仅存片段</span>
            )}
            <button
              disabled={busy || (!!rule && draft.skill.includes(rule))}
              onClick={() =>
                insert(
                  rule ||
                    "核查「" +
                      hit.title +
                      "」的来源、时效和适用范围，证据不足时保留缺口。",
                )
              }
            >
              {rule && draft.skill.includes(rule) ? (
                <>
                  <Check />
                  已加入草稿
                </>
              ) : (
                <>
                  加入规则 <Plus />
                </>
              )}
            </button>
          </div>
        </section>
      )}
      <div className="geoTools">
        <div>
          <button aria-label="放大地形" onClick={() => api.current?.zoom(1.25)}>
            <Plus />
          </button>
          <button aria-label="缩小地形" onClick={() => api.current?.zoom(0.8)}>
            <Minus />
          </button>
        </div>
        <button
          className="north"
          aria-label="恢复初始视角"
          title="恢复初始视角"
          onClick={() => api.current?.zoom(0)}
        >
          N<i />
        </button>
      </div>
    </div>
  );
}

export function Floating({
  children,
  side,
  full = false,
}: {
  children: ReactNode;
  side: string;
  full?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const node = ref.current!;
    function constrain() {
      if (!node.style.left) return;
      node.style.left =
        Math.max(0, Math.min(node.offsetLeft, innerWidth - node.offsetWidth)) +
        "px";
      node.style.top =
        Math.max(
          0,
          Math.min(node.offsetTop, innerHeight - node.offsetHeight - 58),
        ) + "px";
    }
    const observer = new ResizeObserver(constrain);
    observer.observe(node);
    window.addEventListener("resize", constrain);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", constrain);
    };
  }, []);
  return (
    <section
      ref={ref}
      className={"panel floating " + side + (full ? " immersive" : "")}
      onPointerDown={(e) => {
        const el = e.target as HTMLElement;
        if (
          full ||
          innerWidth <= 760 ||
          !el.closest(".bar") ||
          el.closest("button")
        )
          return;
        const n = e.currentTarget;
        drag.current = {
          x: e.clientX - n.offsetLeft,
          y: e.clientY - n.offsetTop,
        };
        n.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const n = e.currentTarget;
        n.style.left =
          Math.max(
            0,
            Math.min(innerWidth - n.offsetWidth, e.clientX - drag.current.x),
          ) + "px";
        n.style.top =
          Math.max(
            0,
            Math.min(
              innerHeight - n.offsetHeight - 58,
              e.clientY - drag.current.y,
            ),
          ) + "px";
        n.style.right = "auto";
      }}
      onLostPointerCapture={() => (drag.current = null)}
    >
      {children}
    </section>
  );
}
