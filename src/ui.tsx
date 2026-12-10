import type { ReactNode } from "react";
import { STATE_META } from "./machine";
import { REVIEW_LABEL, STATUS_LABEL, THEME_LABEL, type CardStatus, type ReviewState, type SessionState, type Theme } from "./types";

export function ThemeTag({ theme }: { theme: Theme }) {
  return <span className={"theme-tag theme-" + theme}>{THEME_LABEL[theme]}</span>;
}

export function StatusBadge({ status }: { status: CardStatus }) {
  return <span className={"status-badge status-" + status}>{STATUS_LABEL[status]}</span>;
}

export function ReviewBadge({ review }: { review: ReviewState }) {
  if (review === "draft") return null;
  return <span className={"review-badge review-" + review}>{REVIEW_LABEL[review]}</span>;
}

export function StateBadge({ state }: { state: SessionState }) {
  const meta = STATE_META[state];
  return <span className={"state-badge group-" + meta.group}>{meta.label}</span>;
}

export function Panel({
  title,
  aside,
  children,
  className
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={"panel " + (className ?? "")}>
      <div className="panel-head">
        <p className="panel-title">{title}</p>
        {aside ? <span className="panel-aside">{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}

export function Btn({
  children,
  onClick,
  variant = "ghost",
  disabled = false,
  type = "button"
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "danger";
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button type={type} className={"btn " + variant} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

export function Empty({ title, note }: { title: string; note?: string }) {
  return (
    <div className="empty">
      <p>{title}</p>
      {note ? <span>{note}</span> : null}
    </div>
  );
}

export function Kicker({ children }: { children: ReactNode }) {
  return <p className="kicker">{children}</p>;
}
