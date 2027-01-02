import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient, ensureCsrfCookie } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import styles from "./LoginPage.module.css";

/** Used at /login for the admin, and at /pos itself, where signing in stays on the POS. */
export function LoginPage({ pos = false }: { pos?: boolean }) {
  const { refreshUser } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [needs2fa, setNeeds2fa] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await ensureCsrfCookie();
      if (!needs2fa) {
        const res = await apiClient.POST("/api/v1/auth/login/", {
          body: { username, password },
        });
        const { status } = res.response;
        if (res.error) {
          setError(
            status === 429
              ? "Too many wrong tries. Wait 15 minutes, then try again."
              : "Wrong username or password.",
          );
          return;
        }
        if (res.data?.status === "2fa_required") {
          setNeeds2fa(true);
          return;
        }
        await refreshUser();
        if (!pos) navigate("/");
      } else {
        const res = await apiClient.POST("/api/v1/auth/2fa/verify/", {
          body: { code },
        });
        if (res.error) {
          setError("Invalid authentication or recovery code.");
          return;
        }
        await refreshUser();
        if (!pos) navigate("/");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className={styles.container}>
      <div className={styles.scene} aria-hidden="true" />
      <div className={styles.formSide}>
      <form className={styles.card} onSubmit={handleLogin}>
        <img className={styles.logo} src="/images/brand/app-icon.svg" alt="" width={56} height={56} />
        <h1 className={styles.title}>{pos ? "Kwargana POS" : "Kwargana Admin"}</h1>
        <p className={styles.subtitle}>
          {needs2fa ? "Enter your authenticator or recovery code" : pos ? "Sign in to start selling" : "Sign in to manage your business"}
        </p>

        {error && (
          <div role="alert" className={styles.error}>
            {error}
          </div>
        )}

        {!needs2fa ? (
          <>
            <div className={styles.field}>
              <label htmlFor="username">Username</label>
              <input
                id="username"
                type="text"
                required
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </>
        ) : (
          <div className={styles.field}>
            <label htmlFor="totp">Two-factor code</label>
            <input
              id="totp"
              type="text"
              required
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
        )}

        <button className={styles.button} type="submit" disabled={submitting}>
          {submitting ? "Signing in..." : needs2fa ? "Verify & Sign In" : "Sign In"}
        </button>
      </form>
      </div>
    </main>
  );
}
