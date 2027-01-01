import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Something to put on paper. It stays hidden on screen; when the browser prints, it is the only
 * thing on the page. The print window can also save it as a PDF, so no server library is needed.
 */
export function PrintSheet({
  children,
  onDone,
  className = "",
}: {
  children: ReactNode;
  onDone: () => void;
  className?: string;
}) {
  useEffect(() => {
    window.addEventListener("afterprint", onDone);
    const timer = window.setTimeout(() => window.print(), 50);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", onDone);
    };
    // Print once, when the sheet appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(<div className={`print-sheet ${className}`}>{children}</div>, document.body);
}
