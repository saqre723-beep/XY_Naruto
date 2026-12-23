import type { ReactNode } from "react";

interface ShellProps {
  title: string;
  titleAr?: string;
  onBack?: () => void;
  backLabel?: string;
  right?: ReactNode;
  footer: ReactNode;
  children: ReactNode;
  glass?: boolean;
  noPad?: boolean;
}

/**
 * Strict 3-row layout used by EVERY menu overlay:
 *  1) pinned header, 2) scrollable middle (flex:1; min-height:0; overflow-y:auto), 3) pinned action bar.
 */
export function MenuShell({ title, titleAr, onBack, backLabel = "BACK", right, footer, children, glass, noPad }: ShellProps) {
  return (
    <div className={`menu-root fade-in${glass ? " glass" : ""}`} role="dialog" aria-label={title}>
      <header className="menu-header">
        {onBack && (
          <button className="pbtn sm" onClick={onBack}>
            ‹ {backLabel}
          </button>
        )}
        <div className="menu-title">{title}</div>
        {titleAr && (
          <div className="ar dim" style={{ fontSize: 14 }}>
            {titleAr}
          </div>
        )}
        <div style={{ marginLeft: "auto", display: "flex", gap: 6, alignItems: "center" }}>{right}</div>
      </header>
      <main className="menu-body" style={noPad ? { padding: 0 } : undefined}>
        {children}
      </main>
      <footer className="menu-footer">{footer}</footer>
    </div>
  );
}
