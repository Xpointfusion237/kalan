import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: memberships } = await supabase
    .from("school_memberships")
    .select("role, school_id, schools(name, code)")
    .eq("user_id", user.id)
    .eq("is_active", true);

  return (
    <main className="dashboard">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">K</span><span>KALAN</span></div>
        <p className="nav-label">Espace de travail</p>
        <span className="nav-item active">Vue générale</span>
        <span className="nav-item">Élèves</span>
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
          <p className="muted">Votre espace de gestion scolaire est initialisé. Les données de chaque établissement restent isolées par les règles de sécurité.</p>
          {memberships?.length ? memberships.map((membership) => {
            const school = membership.schools as unknown as { name: string; code: string | null } | null;
            return <div className="info-card" key={membership.school_id}>
              <h3>{school?.name ?? "Établissement"}</h3>
              <p className="muted">Rôle : {membership.role}{school?.code ? ` · Code : ${school.code}` : ""}</p>
            </div>;
          }) : <div className="info-card">
            <h3>Configuration initiale requise</h3>
            <p className="muted">Votre compte est connecté, mais aucun établissement ne lui est encore associé. L’espace administrateur et le premier établissement seront activés lors de la configuration initiale.</p>
          </div>}
        </div>
      </section>
    </main>
  );
}