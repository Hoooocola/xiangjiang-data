import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "./types";

const KEY = "xiangjiang.studio.sessions.v1";

function load(): Session[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as Session[]) : [];
  } catch {
    return [];
  }
}

interface StoreValue {
  sessions: Session[];
  create: (session: Session) => void;
  update: (id: string, updater: (session: Session) => Session) => void;
  get: (id: string) => Session | undefined;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [sessions, setSessions] = useState<Session[]>(() => load());

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(sessions));
    } catch {
      // Local demo only; ignore quota errors.
    }
  }, [sessions]);

  const create = (session: Session) => {
    setSessions((prev) => [session, ...prev.filter((item) => item.id !== session.id)]);
  };

  const update = (id: string, updater: (session: Session) => Session) => {
    setSessions((prev) => prev.map((item) => (item.id === id ? updater(item) : item)));
  };

  const get = (id: string) => sessions.find((item) => item.id === id);

  return <StoreContext.Provider value={{ sessions, create, update, get }}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore must be used inside StoreProvider");
  return value;
}
