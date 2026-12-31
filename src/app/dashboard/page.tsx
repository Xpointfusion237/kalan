import { redirect } from "next/navigation";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

async function createSchoolAction(formData: FormData) {
  "use server";

  const name = String(formData.get("schoolName") ?? "").trim();
  const city = String(formData.get("city") ?? "").trim();

  if (!name || !city) {
    redirect("/dashboard?setup=invalid");
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { error } = await supabase.rpc("platform_create_school", {
    p_name: name,
    p_city: city
  });

  if (error) {
    console.error("KALAN school onboarding failed:", error.code);
    redirect("/dashboard?setup=failed");
  }

  revalidatePath("/dashboard");
  redirect("/dashboard?setup=created");
}

export default async function DashboardPage({
  searchParams
}: {
  searchParams: Promise<{ setup?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: memberships } = await supabase
    .from("school_memberships")
    .select("role, school_id, schools(name, code, address)")
    .eq("user_id", user.id)
    .eq("is_active", true);

  return (
    <main className="dashboard">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">K</span><span>KALAN</span></div>
        <p className="nav-label">Espace de travail</p>
        <span className="nav-item active">Vue générale</span>
        <Link className="nav-item" href="/dashboard/classes">Classes et niveaux</Link>
        <Link className="nav-item" href="/dashboard/academic">Année et matières</Link>
        <Link className="nav-item" href="/dashboard/attendance">Présences et absences</Link>
        <Link className="nav-item" href="/dashboard/students">Élèves</Link>
        <span className="nav-item">Personnel</span>
        <span className="nav-item">Pédagogie</span>
        <span className="nav-item">Finances</span>
        <span className="nav-item">Ressources humaines</span>
        <span className="nav-item">Paramètres</span>
      </aside>
      <section className="main-area">
        <header className="topbar">
          <span className="user-chip">{user.email}</span>
          <form action="/auth/signout" method="post"><button className="logout" type="submit">Déconnexion</button></form>
        </header>
        <div className="content">
          <div className="eyebrow" style={{ color: "var(--teal)" }}>Tableau de bord</div>
          <h1>Bienvenue dans KALAN</h1>
          <p className="muted">Espace central de gestion de la plateforme. Les données de chaque établissement restent séparées et protégées.</p>

          {params.setup === "created" && (
            <div className="setup-success" role="status">L’établissement de test a été créé et votre compte y est associé comme propriétaire.</div>
          )}
          {params.setup === "failed" && (
            <div className="form-error" role="alert">La création n’a pas abouti. Vérifiez que vous êtes connecté avec le compte propriétaire de KALAN, puis réessayez.</div>
          )}
          {params.setup === "invalid" && (
            <div className="form-error" role="alert">Veuillez renseigner le nom et la ville de l’établissement.</div>
          )}

          {memberships?.length ? memberships.map((membership) => {
            const school = membership.schools as unknown as { name: string; code: string | null; address: string | null } | null;
            return <div className="info-card" key={membership.school_id}>
              <h3>{school?.name ?? "Établissement"}</h3>
              <p className="muted">Rôle dans cet établissement : <strong>{membership.role}</strong>{school?.code ? ` · Code : ${school.code}` : ""}</p>
              {school?.address && <p className="muted">{school.address}</p>}
            </div>;
          }) : (
            <section className="info-card onboarding-card">
              <h3>Créer votre premier établissement de test</h3>
              <p className="muted">Votre compte propriétaire KALAN est connecté. Créez un établissement de démonstration pour commencer à tester les modules de gestion scolaire.</p>
              <form action={createSchoolAction} className="setup-form">
                <div className="setup-fields">
                  <div className="field">
                    <label htmlFor="schoolName">Nom de l’établissement</label>
                    <input id="schoolName" name="schoolName" type="text" defaultValue="Aliman Hamad" maxLength={160} required />
                  </div>
                  <div className="field">
                    <label htmlFor="city">Ville</label>
                    <input id="city" name="city" type="text" defaultValue="Bouaké" maxLength={120} required />
                  </div>
                </div>
                <button className="primary-btn" type="submit">Créer l’établissement de test</button>
                <p className="setup-hint">Pays : Côte d’Ivoire · Devise : FCFA (XOF) · Langue : Français</p>
              </form>
            </section>
          )}
        </div>
      </section>
    </main>
  );
}
