"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function HomePage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (authError) throw authError;
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connexion impossible. Vérifiez vos identifiants.");
    } finally {
      setLoading(false);
    }
  }

  async function handlePasswordReset() {
    setError("");
    setNotice("");
    if (!email.trim()) {
      setError("Saisissez votre adresse e-mail pour recevoir un lien de réinitialisation.");
      return;
    }
    setResetLoading(true);
    try {
      const supabase = createClient();
      const redirectTo = new URL("/auth/callback?next=/auth/reset-password", window.location.origin).toString();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
      if (resetError) throw resetError;
      setNotice("Si cette adresse correspond à un compte, un lien de réinitialisation vient d'être envoyé. Vérifiez votre boîte de réception et vos courriers indésirables.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'envoyer le lien de réinitialisation.");
    } finally {
      setResetLoading(false);
    }
  }

  return (
    <main className="shell">
      <section className="brand-panel">
        <div className="brand"><span className="brand-mark">K</span><span>KALAN</span></div>
        <div className="brand-copy">
          <div className="eyebrow">Plateforme de gestion scolaire</div>
          <h1>L’école mieux organisée, chaque jour.</h1>
          <p>Un espace centralisé pour les élèves, les équipes, la pédagogie et la gestion financière de votre établissement.</p>
        </div>
        <div className="brand-foot">KALAN · Gestion scolaire · Côte d’Ivoire</div>
      </section>
      <section className="form-panel">
        <div className="form-wrap">
          <div className="eyebrow" style={{ color: "var(--blue)" }}>Espace sécurisé</div>
          <h2>Connexion</h2>
          <p className="form-intro">Connectez-vous à votre espace de gestion KALAN.</p>
          <form onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="email">Adresse e-mail</label>
              <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nom@etablissement.ci" />
            </div>
            <div className="field">
              <label htmlFor="password">Mot de passe</label>
              <div style={{ position: "relative" }}>
                <input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Votre mot de passe" style={{ paddingRight: 48, width: "100%" }} />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  aria-pressed={showPassword}
                  title={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", display: "grid", placeItems: "center", width: 32, height: 32, padding: 0, border: 0, background: "transparent", color: "var(--muted, #64748b)", cursor: "pointer" }}
                >
                  {showPassword ? (
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M3 3l18 18" /><path d="M10.6 10.6a2 2 0 002.8 2.8" /><path d="M9.9 5.2A10.8 10.8 0 0112 5c5.5 0 9 7 9 7a15.7 15.7 0 01-3.1 3.8" /><path d="M6.2 6.2C4.1 7.6 3 12 3 12s3.5 7 9 7a10.7 10.7 0 004-.8" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" /><circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>
            <button className="primary-btn" type="submit" disabled={loading}>{loading ? "Connexion..." : "Se connecter"}</button>
            <button type="button" onClick={handlePasswordReset} disabled={resetLoading} style={{ width: "100%", marginTop: 14, border: 0, background: "transparent", color: "var(--blue)", cursor: "pointer", fontWeight: 600 }}>
              {resetLoading ? "Envoi en cours..." : "Mot de passe oublié ?"}
            </button>
            {error && <p className="form-error" role="alert">{error}</p>}
            {notice && <p role="status" style={{ marginTop: 14, padding: 12, borderRadius: 9, color: "#176044", background: "#eaf8f0", fontSize: 13, lineHeight: 1.6 }}>{notice}</p>}
          </form>
          <p className="form-note">L’accès est réservé aux utilisateurs autorisés par leur établissement. Si vous n’avez pas encore de compte, contactez l’administrateur KALAN.</p>
        </div>
      </section>
    </main>
  );
}