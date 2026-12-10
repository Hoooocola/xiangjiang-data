import type { ReactNode } from "react";
import { Link } from "../router";

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="shell">
      <header className="shell-header">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>
            湘江 2035 <em>研究台</em>
          </span>
        </Link>
        <nav className="nav" aria-label="主导航">
          <Link to="/">研究台</Link>
          <Link to="/method">方法</Link>
        </nav>
        <div className="header-right">
          <span className="a1-chip">A3 · 研究台</span>
          <Link to="/new" className="btn primary small">
            新建研究
          </Link>
        </div>
      </header>
      <main className="shell-main">{children}</main>
    </div>
  );
}
