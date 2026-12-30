"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function HomePage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError) throw authError;
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connexion impossible. Vérifiez vos identifiants.");
    } finally {
      setLoading(false);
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
              <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Votre mot de passe" />
            </div>
            <button className="primary-btn" type="submit" disabled={loading}>{loading ? "Connexion..." : "Se connecter"}</button>
            {error && <p className="form-error" role="alert">{error}</p>}
          </form>
          <p className="form-note">L’accès est réservé aux utilisateurs autorisés par leur établissement. Si vous n’avez pas encore de compte, contactez l’administrateur KALAN.</p>
        </div>
      </section>
    </main>
  );
}