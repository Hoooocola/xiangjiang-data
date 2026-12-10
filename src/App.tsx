import { useEffect, useRef } from "react";
import { Shell } from "./components/Shell";
import { buildDemoSession, type DemoStage } from "./mock";
import { BriefPage } from "./pages/Brief";
import { FeedbackPage } from "./pages/Feedback";
import { Landing } from "./pages/Landing";
import { MethodPage } from "./pages/Method";
import { NewSessionPage } from "./pages/NewSession";
import { WorkbenchPage } from "./pages/Workbench";
import { Link, navigate, useLocation } from "./router";
import { StoreProvider, useStore } from "./store";

const DEMO_STAGES: DemoStage[] = ["plan", "collect", "verify", "review", "brief", "feedback", "deviation", "archive"];

function DemoRedirect() {
  const { create } = useStore();
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get("stage") ?? "plan") as DemoStage;
    const stage = DEMO_STAGES.includes(raw) ? raw : "plan";
    const session = buildDemoSession(stage);
    create(session);
    const target =
      stage === "brief"
        ? "/s/" + session.id + "/brief"
        : stage === "feedback"
          ? "/s/" + session.id + "/feedback"
          : "/s/" + session.id;
    navigate(target, true);
  }, []);

  return (
    <div className="center-state">
      <p className="kicker">LOADING DEMO</p>
      <h1>正在准备示例研究…</h1>
    </div>
  );
}

function NotFound() {
  return (
    <Shell>
      <div className="center-state">
        <p className="kicker">404 / NOT FOUND</p>
        <h1>页面不存在</h1>
        <Link to="/" className="btn ghost">← 回研究台</Link>
      </div>
    </Shell>
  );
}

function RouterView() {
  const location = useLocation();
  const path = location.split("?")[0];

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [location]);

  if (path === "/") return <Shell><Landing /></Shell>;
  if (path === "/new") return <Shell><NewSessionPage /></Shell>;
  if (path === "/method") return <Shell><MethodPage /></Shell>;
  if (path === "/demo") return <DemoRedirect />;

  const match = path.match(/^\/s\/([^/]+)(\/brief|\/feedback)?$/);
  if (match) {
    const id = decodeURIComponent(match[1]);
    if (match[2] === "/brief") return <BriefPage id={id} />;
    if (match[2] === "/feedback") return <Shell><FeedbackPage id={id} /></Shell>;
    return <Shell><WorkbenchPage id={id} /></Shell>;
  }

  return <NotFound />;
}

export default function App() {
  return (
    <StoreProvider>
      <RouterView />
    </StoreProvider>
  );
}
