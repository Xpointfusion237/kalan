"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Le mot de passe doit contenir au moins 8 caractères.");
      return;
    }
    if (password !== confirmation) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "La mise à jour du mot de passe a échoué. Demandez un nouveau lien.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="form-panel" style={{ minHeight: "100vh" }}>
      <div className="form-wrap">
        <div className="eyebrow" style={{ color: "var(--blue)" }}>Compte sécurisé KALAN</div>
        <h2>Créer un nouveau mot de passe</h2>
        <p className="form-intro">Choisissez un mot de passe unique d'au moins 8 caractères.</p>
        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="password">Nouveau mot de passe</label>
            <input id="password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="confirmation">Confirmer le mot de passe</label>
            <input id="confirmation" type="password" autoComplete="new-password" required minLength={8} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
          </div>
          <button className="primary-btn" type="submit" disabled={loading}>{loading ? "Enregistrement..." : "Enregistrer le mot de passe"}</button>
          {error && <p className="form-error" role="alert">{error}</p>}
        </form>
      </div>
    </main>
  );
}