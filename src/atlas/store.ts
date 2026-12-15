import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Report } from "./research";

let instance: DatabaseSync | undefined;
function db() {
  if (instance) return instance;
  const root =
    process.env.STUDIO_DATA_DIR || join(process.cwd(), ".data", "agent-studio");
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const connection = new DatabaseSync(join(root, "atlas.sqlite"));
  connection.exec(`
 PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS readers(id TEXT PRIMARY KEY,name TEXT NOT NULL,secret TEXT UNIQUE NOT NULL);
 CREATE TABLE IF NOT EXISTS logins(token TEXT PRIMARY KEY,reader TEXT NOT NULL REFERENCES readers(id),expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS studies(id TEXT PRIMARY KEY,reader TEXT NOT NULL REFERENCES readers(id),title TEXT NOT NULL,created INTEGER NOT NULL,body TEXT NOT NULL,shared INTEGER DEFAULT 0,revision INTEGER DEFAULT 0);
 CREATE INDEX IF NOT EXISTS mine ON studies(reader,created DESC);
 CREATE INDEX IF NOT EXISTS gallery ON studies(shared,created DESC);
 CREATE TABLE IF NOT EXISTS surveys(reader TEXT NOT NULL REFERENCES readers(id),task TEXT NOT NULL,note TEXT NOT NULL,PRIMARY KEY(reader,task));`);
  instance = connection;
  return connection;
}
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const random = () => randomBytes(32).toString("base64url");
const local = (r: Request) =>
  /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(r.headers.get("host") || "");
const cookie = (r: Request) => (local(r) ? "atlas_local" : "__Host-atlas");
function token(r: Request) {
  const raw = r.headers
    .get("cookie")
    ?.split(/;\s*/)
    .find((v) => v.startsWith(cookie(r) + "="))
    ?.split("=")[1];
  return hash(raw || "");
}
export function reader(r: Request) {
  return db()
    .prepare(
      "SELECT id,name FROM readers JOIN logins ON reader=id WHERE token=? AND expires>?",
    )
    .get(token(r), Date.now()) as { id: string; name: string } | undefined;
}
export function logout(r: Request) {
  db()
    .prepare("DELETE FROM logins WHERE token=? OR expires<=?")
    .run(token(r), Date.now());
  return (
    cookie(r) +
    "=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0" +
    (local(r) ? "" : "; Secure")
  );
}
export function signIn(
  r: Request,
  input:
    | { action: "register"; name: string }
    | { action: "login"; code: string },
) {
  const code = input.action === "register" ? random() : input.code;
  if (input.action === "register")
    db()
      .prepare("INSERT INTO readers VALUES(?,?,?)")
      .run(randomUUID(), input.name, hash(code));
  const account = db()
    .prepare("SELECT id,name FROM readers WHERE secret=?")
    .get(hash(code));
  if (!account) return null;
  logout(r);
  const value = random(),
    ttl = 7 * 86400;
  db()
    .prepare("INSERT INTO logins VALUES(?,?,?)")
    .run(hash(value), account.id, Date.now() + ttl * 1000);
  return {
    header:
      cookie(r) +
      "=" +
      value +
      "; HttpOnly; Path=/; SameSite=Lax; Max-Age=" +
      ttl +
      (local(r) ? "" : "; Secure"),
    account,
    code: input.action === "register" ? code : undefined,
  };
}
export function list(reader?: string) {
  const fields = "SELECT id,title,created,shared FROM studies WHERE ";
  return reader
    ? db()
        .prepare(fields + "reader=? ORDER BY created DESC LIMIT 100")
        .all(reader)
    : db()
        .prepare(fields + "shared=1 ORDER BY created DESC LIMIT 100")
        .all();
}
export function save(reader: string, report: Report) {
  db()
    .prepare(
      "INSERT INTO studies(id,reader,title,created,body) VALUES(?,?,?,?,?)",
    )
    .run(
      report.id,
      reader,
      report.question,
      report.created,
      JSON.stringify(report),
    );
}
export function read(id: string, reader?: string) {
  const row = db()
    .prepare("SELECT * FROM studies WHERE id=? AND (reader=? OR shared=1)")
    .get(id, reader || "");
  if (!row) return null;
  const own = row.reader === reader;
  const report: Report = JSON.parse(String(row.body));
  if (!own) report.turns = [];
  return { report, own, shared: !!row.shared, revision: Number(row.revision) };
}
export function update(reader: string, report: Report, revision: number) {
  return db()
    .prepare(
      "UPDATE studies SET body=?,revision=revision+1 WHERE id=? AND reader=? AND revision=?",
    )
    .run(JSON.stringify(report), report.id, reader, revision).changes;
}
export function share(reader: string, id: string, shared: boolean) {
  return db()
    .prepare("UPDATE studies SET shared=? WHERE id=? AND reader=?")
    .run(+shared, id, reader).changes;
}
export const tasks = [
  "鹅羊山 · 核实公交站至入口的步行障碍",
  "岳麓山 · 记录公共休息点开放条件",
  "大王山 · 核实免费设施及开放时段",
];
export function surveys(reader: string) {
  return db()
    .prepare("SELECT task,note FROM surveys WHERE reader=?")
    .all(reader);
}
export function participate(reader: string, task: string, note?: string) {
  if (note === undefined)
    db()
      .prepare("INSERT OR IGNORE INTO surveys VALUES(?,?,'')")
      .run(reader, task);
  else
    return db()
      .prepare("UPDATE surveys SET note=? WHERE reader=? AND task=?")
      .run(note, reader, task).changes;
  return true;
}
