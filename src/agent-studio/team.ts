import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { z } from "zod";
import { agents, template, type Agent, type Workspace } from "./training";
import type { Member } from "./personal";

const directory =
  process.env.STUDIO_DATA_DIR ||
  path.join(process.cwd(), ".data", "agent-studio");
let connection: DatabaseSync | undefined;
function database() {
  if (connection) return connection;
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path.join(directory, "training.sqlite"));
  db.exec(`PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,name TEXT UNIQUE NOT NULL,admin INTEGER NOT NULL,enabled INTEGER NOT NULL,grants TEXT NOT NULL,secret TEXT UNIQUE NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS single_owner ON accounts(admin) WHERE admin=1;
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,account TEXT NOT NULL REFERENCES accounts(id),expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS workspaces(agent TEXT PRIMARY KEY,revision INTEGER NOT NULL,body TEXT NOT NULL);`);
  // Bootstrap only a fresh volume. A redeploy must never reset the owner's code.
  const digest = process.env.STUDIO_ADMIN_SHA256;
  if (digest && /^[a-f0-9]{64}$/.test(digest)) {
    db.prepare("INSERT OR IGNORE INTO accounts VALUES(?,?,1,1,?,?)").run(
      randomUUID(),
      "管理员",
      "[]",
      digest,
    );
  }
  connection = db;
  return db;
}
export function workspace(agent: Agent): Workspace {
  const row = database()
    .prepare("SELECT body FROM workspaces WHERE agent=?")
    .get(agent[0]);
  if (row) return JSON.parse(String(row.body));
  const legacy = path.join(directory, agent[0] + ".json");
  if (existsSync(legacy)) return JSON.parse(readFileSync(legacy, "utf8"));
  return { revision: 0, draft: template(agent), runs: [], versions: [] };
}
export function commit(agent: Agent, state: Workspace, request: Request) {
  const db = database();
  db.exec("BEGIN IMMEDIATE");
  try {
    if (!hasAccess(identity(request), agent[0])) return false;
    if (workspace(agent).revision !== state.revision) return false;
    state.revision++;
    db.prepare(
      "INSERT INTO workspaces VALUES(?,?,?) ON CONFLICT(agent) DO UPDATE SET revision=excluded.revision,body=excluded.body",
    ).run(agent[0], state.revision, JSON.stringify(state));
    db.exec("COMMIT");
    return true;
  } finally {
    if (db.isTransaction) db.exec("ROLLBACK");
  }
}
const token = () => randomBytes(32).toString("base64url");
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const local = (request: Request) =>
  /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.get("host") ?? "");
export function allowed(request: Request) {
  const host = request.headers.get("host") ?? "";
  const origin = request.headers.get("origin");
  const address = (local(request) ? "http://" : "https://") + host;
  const domain = process.env.RAILWAY_PUBLIC_DOMAIN;
  const originSetting =
    process.env.STUDIO_ORIGIN || (domain && "https://" + domain);
  const known = local(request) || address === originSetting;
  return (
    known &&
    (!origin || origin === address) &&
    request.headers.get("sec-fetch-site") !== "cross-site"
  );
}
const cookieName = (req: Request) =>
  local(req) ? "studio_local" : "__Host-studio";
const session = (req: Request) =>
  hash(
    (req.headers.get("cookie") ?? "")
      .split(/;\s*/)
      .find((pair) => pair.startsWith(cookieName(req) + "="))
      ?.split("=")[1] ?? "",
  );
function member(row: Record<string, unknown>): Member {
  return {
    id: String(row.id),
    name: String(row.name),
    admin: Boolean(row.admin),
    enabled: Boolean(row.enabled),
    grants: JSON.parse(String(row.grants)),
  };
}
export function identity(req: Request) {
  const row = database()
    .prepare(
      "SELECT accounts.* FROM accounts JOIN sessions ON accounts.id=sessions.account WHERE token=? AND expires>? AND enabled=1",
    )
    .get(session(req), Date.now());
  return row ? member(row) : null;
}
export function hasAccess(user: Member | null, id: string) {
  return Boolean(user && (user.admin || user.grants.includes(id)));
}
export function error(message: string, status = 400) {
  return Response.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
function canSetup(req: Request) {
  return (
    local(req) &&
    process.env.NODE_ENV !== "production" &&
    !database().prepare("SELECT id FROM accounts WHERE admin=1").get()
  );
}
export function teamInfo(req: Request, user: Member | null, code?: string) {
  const members = user?.admin
    ? database()
        .prepare("SELECT * FROM accounts ORDER BY rowid")
        .all()
        .map(member)
    : [];
  return Response.json(
    { user, members, code, setup: canSetup(req) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
const accountInput = z.object({
  action: z.enum([
    "setup",
    "login",
    "logout",
    "invite",
    "permissions",
    "disable",
    "rotate",
  ]),
  code: z.string().trim().max(100).optional(),
  name: z.string().trim().min(1).max(32).optional(),
  id: z.string().optional(),
  grants: z
    .array(z.string().refine((id) => agents.some((agent) => agent[0] === id)))
    .max(9)
    .optional(),
});
export function manage(req: Request, body: unknown) {
  const parsed = accountInput.safeParse(body);
  if (!parsed.success) return error("请检查账号名称和权限。");
  const { action, code, name, id, grants } = parsed.data;
  const db = database();
  const fresh = token();
  db.exec("BEGIN IMMEDIATE");
  try {
    const actor = identity(req);
    let response: Response;
    if (action === "login" || action === "setup" || action === "logout") {
      const setup = action === "setup";
      if (setup) {
        if (!canSetup(req)) return error("请联系管理员获取登录码。", 403);
        db.prepare("INSERT INTO accounts VALUES(?,?,1,1,?,?)").run(
          randomUUID(),
          "管理员",
          "[]",
          hash(fresh),
        );
      }
      const logout = action === "logout";
      const row = logout
        ? null
        : db
            .prepare("SELECT * FROM accounts WHERE secret=? AND enabled=1")
            .get(hash(setup ? fresh : (code ?? "")));
      if (!logout && !row) return error("登录码无效或账号已停用。", 401);
      db.prepare("DELETE FROM sessions WHERE token=? OR expires<=?").run(
        session(req),
        Date.now(),
      );
      const value = logout ? "" : token();
      const ttl = logout ? 0 : 43200;
      if (row)
        db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
          hash(value),
          row.id,
          Date.now() + ttl * 1000,
        );
      response = teamInfo(
        req,
        row ? member(row) : null,
        setup ? fresh : undefined,
      );
      response.headers.set(
        "Set-Cookie",
        cookieName(req) +
          "=" +
          value +
          "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
          ttl +
          (local(req) ? "" : "; Secure"),
      );
    } else {
      if (!actor?.admin) return error("需要管理员权限", 403);
      if (action === "invite") {
        if (!name || !grants?.length)
          return error("请填写昵称并分配至少一个 Agent。");
        if (db.prepare("SELECT id FROM accounts WHERE name=?").get(name))
          return error("此昵称已使用。");
        db.prepare("INSERT INTO accounts VALUES(?,?,0,1,?,?)").run(
          randomUUID(),
          name,
          JSON.stringify(grants),
          hash(fresh),
        );
      } else {
        if (
          !id ||
          !db.prepare("SELECT id FROM accounts WHERE id=? AND admin=0").get(id)
        )
          return error("成员不存在");
        if (action === "permissions") {
          if (!grants?.length)
            return error("请至少分配一个方向，或停用该成员。");
          db.prepare("UPDATE accounts SET grants=? WHERE id=?").run(
            JSON.stringify(grants),
            id,
          );
        } else {
          db.prepare("UPDATE accounts SET secret=?,enabled=? WHERE id=?").run(
            hash(fresh),
            action === "rotate" ? 1 : 0,
            id,
          );
          db.prepare("DELETE FROM sessions WHERE account=?").run(id);
        }
      }
      response = teamInfo(
        req,
        actor,
        action === "invite" || action === "rotate" ? fresh : undefined,
      );
    }
    db.exec("COMMIT");
    return response;
  } finally {
    if (db.isTransaction) db.exec("ROLLBACK");
  }
}
