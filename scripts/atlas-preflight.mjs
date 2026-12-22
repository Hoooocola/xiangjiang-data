import { backup, DatabaseSync } from "node:sqlite";
import { existsSync, renameSync, chmodSync } from "node:fs";
import { join } from "node:path";
const root = process.env.STUDIO_DATA_DIR || "/data";
const source = join(root, "training.sqlite"),
  snapshot = join(root, "before-atlas-v1.sqlite");
if (process.env.RAILWAY_ENVIRONMENT_ID && !existsSync(source))
  throw Error("Training volume missing. Check mount before serving.");
if (existsSync(source)) {
  const db = new DatabaseSync(source, { readOnly: true });
  const verify = (d) => {
    if (d.prepare("PRAGMA quick_check").get().quick_check !== "ok")
      throw Error("Database verification failed");
    return ["accounts", "sessions", "workspaces"]
      .map((t) => d.prepare("SELECT count(*) AS n FROM " + t).get().n)
      .join("/");
  };
  const before = verify(db);
  if (!existsSync(snapshot)) {
    const tmp = snapshot + ".part";
    await backup(db, tmp);
    chmodSync(tmp, 0o600);
    const check = new DatabaseSync(tmp, { readOnly: true });
    if (verify(check) !== before) throw Error("Snapshot verification failed");
    check.close();
    renameSync(tmp, snapshot);
  }
  db.close();
  console.info("Training DB preflight passed");
}
