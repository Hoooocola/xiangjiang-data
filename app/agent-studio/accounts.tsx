import { ThemeButton } from "./theme";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { agents } from "@/src/agent-studio/training";
import type { Member } from "@/src/agent-studio/personal";
import { LogOut, Users, X, Copy } from "lucide-react";

type Team = {
  user: Member | null;
  members: Member[];
  setup: boolean;
  code?: string;
};
async function access(body?: object): Promise<Team> {
  const res = await fetch(
    "/agent-studio/api?team=1",
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "请稍后重试");
  return data;
}
function Code({ value, done }: { value: string; done: () => void }) {
  const [copied, mark] = useState(false);
  return (
    <div>
      <h2>请保存专属登录码</h2>
      <p>只显示一次。请私下交给账号本人，凭此码即可登录。</p>
      <input
        aria-label="专属登录码"
        value={value}
        readOnly
        onFocus={(e) => e.target.select()}
      />
      <div className="row">
        <button
          className="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              mark(true);
            } catch {
              alert("请选中登录码手动复制。");
            }
          }}
        >
          <Copy />
          {copied ? "已复制" : "复制登录码"}
        </button>
        <button className="primary" onClick={done}>
          已保存
        </button>
      </div>
    </div>
  );
}
export function Accounts({
  children,
}: {
  children: (user: Member, controls: ReactNode) => ReactNode;
}) {
  const [team, setTeam] = useState<Team>();
  const [error, fail] = useState("");
  const [busy, lock] = useState(false);
  const [selected, select] = useState("");
  const [open, show] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let live = true;
    access()
      .then((result) => {
        if (live) setTeam(result);
      })
      .catch(() => {
        if (live) fail("连接失败，请刷新页面。");
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  async function send(body: object) {
    fail("");
    lock(true);
    try {
      const result = await access(body);
      setTeam(result);
      if (!result.user) {
        show(false);
        select("");
      }
      if (result.code) {
        select("");
        show(true);
      } else if ("action" in body && body.action === "permissions") {
        select("");
        show(false);
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  const trouble = error && <p role="alert">{error}</p>;
  const user = team?.user;
  if (!user)
    return (
      <div className="training signIn">
        <section>
          <div className="loginTitle">
            <h1>湘江数据代理训练台</h1>
            <ThemeButton />
          </div>
          {!team && !error && <p>正在连接团队工作区…</p>}
          {team?.setup ? (
            <>
              <p>
                首次使用，请在本机创建管理员并保存登录码。之后可在团队管理中邀请同事。
              </p>
              <button
                className="primary"
                disabled={busy}
                onClick={() => send({ action: "setup" })}
              >
                创建管理员
              </button>
            </>
          ) : (
            team && (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  send({
                    action: "login",
                    code: new FormData(event.currentTarget).get("code"),
                  });
                }}
              >
                <label>
                  团队登录码
                  <input
                    name="code"
                    type="password"
                    required
                    autoComplete="current-password"
                    placeholder="输入管理员分配的专属登录码…"
                  />
                </label>
                <button className="primary" disabled={busy}>
                  进入训练台
                </button>
                <p>没有登录码？请联系团队管理员。</p>
              </form>
            )
          )}
          {trouble}
        </section>
      </div>
    );
  const target = team.members.find((item) => item.id === selected);
  const controls = (
    <div className="accountMenu">
      <span>
        {user.name}
        {!user.admin && " · 训练员"}
      </span>
      <div className="row">
        {user.admin && (
          <button
            onClick={() => {
              fail("");
              show(true);
            }}
          >
            <Users />
            团队管理
          </button>
        )}
        <button
          aria-label="退出登录"
          title="退出登录"
          disabled={busy}
          onClick={() => {
            if (confirm("退出会清除个人 Key 和未保存的修改，确定退出？"))
              send({ action: "logout" });
          }}
        >
          <LogOut />
          退出
        </button>
      </div>
      {!open && trouble}
    </div>
  );
  return (
    <>
      {children(user, controls)}
      <div className="training teamLayer">
        <dialog
          ref={dialog}
          aria-label="团队管理"
          onCancel={(event) => {
            if (team.code) event.preventDefault();
            else show(false);
          }}
        >
          {team.code ? (
            <Code
              value={team.code}
              done={() => {
                setTeam({ ...team, code: undefined });
                show(false);
              }}
            />
          ) : (
            <>
              <div className="row">
                <h2>团队管理</h2>
                <button aria-label="关闭" onClick={() => show(false)}>
                  <X />
                </button>
              </div>
              <p>训练员可以共同编辑分配的方向。管理员负责发布和回退。</p>
              <label>
                成员
                <select
                  value={selected}
                  onChange={(e) => {
                    select(e.target.value);
                    fail("");
                  }}
                >
                  <option value="">邀请新成员</option>
                  {team.members
                    .filter((m) => !m.admin)
                    .map((m) => (
                      <option value={m.id} key={m.id}>
                        {m.name}
                        {m.enabled ? "" : "（已停用）"}
                      </option>
                    ))}
                </select>
              </label>
              <form
                key={selected}
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = new FormData(e.currentTarget);
                  send({
                    action: target ? "permissions" : "invite",
                    id: target?.id,
                    name: form.get("name") || undefined,
                    grants: form.getAll("grant"),
                  });
                }}
              >
                {!target && (
                  <label>
                    成员昵称
                    <input
                      autoComplete="off"
                      name="name"
                      required
                      maxLength={32}
                      placeholder="输入同事姓名或昵称…"
                    />
                  </label>
                )}
                <fieldset>
                  <legend>可训练方向</legend>
                  {agents.map(([id, name]) => (
                    <label key={id}>
                      <input
                        type="checkbox"
                        name="grant"
                        value={id}
                        defaultChecked={target?.grants.includes(id)}
                      />
                      {name}
                    </label>
                  ))}
                </fieldset>
                <button className="primary" disabled={busy}>
                  {target ? "保存权限" : "生成成员登录码"}
                </button>
              </form>
              {target && (
                <div className="row">
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (confirm("旧登录码和会话将失效，继续吗？"))
                        send({ action: "rotate", id: target.id });
                    }}
                  >
                    {target.enabled ? "重置登录码" : "重新启用并发码"}
                  </button>
                  {target.enabled && (
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (confirm("立即停用该账号并注销其会话？"))
                          send({ action: "disable", id: target.id });
                      }}
                    >
                      停用账号
                    </button>
                  )}
                </div>
              )}
              {trouble}
            </>
          )}
        </dialog>
      </div>
    </>
  );
}
