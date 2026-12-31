import { Link } from "react-router-dom";

/**
 * Isolated POS PWA entrypoint (code-split into its own chunk).
 * Phase 5 expands this with IndexedDB catalog, offline sales queue, shifts, and thermal receipts.
 * IMPORTANT: Never import or store product cost or profit data in this module.
 */
export default function PosApp() {
  return (
    <main style={{ padding: "1.5rem", maxWidth: "900px", margin: "0 auto" }}>
      <h1>Kwargana POS</h1>
      <p>Counter sales terminal shell (offline PWA &amp; sync implemented in Phase 5).</p>
      <Link to="/">Back to Admin</Link>
    </main>
  );
}
