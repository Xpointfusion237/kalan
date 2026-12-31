import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function AcademicPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: membership } = await supabase
    .from("school_memberships")
    .select("school_id, role, schools(name, address)")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (!membership) redirect("/dashboard");

  const [{ data: year, error: yearError }, { data: subjects, error: subjectError }] = await Promise.all([
    supabase.from("school_years")
      .select("id, name, starts_on, ends_on, is_current")
      .eq("school_id", membership.school_id)
      .eq("is_current", true)
      .maybeSingle(),
    supabase.from("subjects")
      .select("id, name, code, coefficient")
      .eq("school_id", membership.school_id)
      .order("name")
  ]);

  const { data: terms, error: termsError } = year
    ? await supabase.from("school_terms")
        .select("id, name, starts_on, ends_on, position")
        .eq("school_id", membership.school_id)
        .eq("school_year_id", year.id)
        .order("position")
    : { data: [], error: null };

  const school = membership.schools as unknown as { name: string; address: string | null } | null;

  return (
    <main className="dashboard">
      <aside className="sidebar">
        <Link className="brand" href="/dashboard"><span className="brand-mark">K</span><span>KALAN</span></Link>
        <p className="nav-label">Espace de travail</p>
        <Link className="nav-item" href="/dashboard">Vue générale</Link>
        <Link className="nav-item" href="/dashboard/classes">Classes et niveaux</Link>
        <Link className="nav-item active" href="/dashboard/academic">Année et matières</Link>
        <span className="nav-item">Élèves</span>
        <span className="nav-item">Personnel</span>
        <span className="nav-item">Pédagogie</span>
        <span className="nav-item">Finances</span>
        <span className="nav-item">Ressources humaines</span>
      </aside>
      <section className="main-area">
        <header className="topbar">
          <span className="user-chip">{user.email}</span>
          <Link className="logout" href="/dashboard">Retour au tableau de bord</Link>
        </header>
        <div className="content">
          <div className="eyebrow" style={{ color: "var(--teal)" }}>Organisation pédagogique</div>
          <h1>Année scolaire et matières</h1>
          <p className="muted">{school?.name ?? "Établissement"} · {school?.address ?? "Côte d’Ivoire"}</p>

          <section className="info-card academic-year-card">
            <div className="academic-title-row">
              <div><h3>Année scolaire active</h3><p className="muted">Calendrier officiel ivoirien 2026-2027</p></div>
              {year?.is_current && <span className="class-count">En cours</span>}
            </div>
            {yearError && <div className="form-error">Impossible de lire l’année scolaire.</div>}
            {year ? <>
              <div className="academic-date-range"><strong>{year.name}</strong><span>{new Date(year.starts_on + "T00:00:00").toLocaleDateString("fr-FR")} — {new Date(year.ends_on + "T00:00:00").toLocaleDateString("fr-FR")}</span></div>
              {termsError && <div className="form-error">Impossible de charger les trimestres.</div>}
              <div className="term-list">
                {(terms ?? []).map((term) => <div className="term-row" key={term.id}>
                  <div><strong>{term.name}</strong><span>{new Date(term.starts_on + "T00:00:00").toLocaleDateString("fr-FR")} au {new Date(term.ends_on + "T00:00:00").toLocaleDateString("fr-FR")}</span></div>
                  <span className="term-index">T{term.position}</span>
                </div>)}
              </div>
            </> : <p className="muted">Aucune année scolaire active n’est définie.</p>}
          </section>

          <section className="info-card">
            <div className="academic-title-row">
              <div><h3>Catalogue des matières</h3><p className="muted">Matières disponibles pour être affectées aux classes et aux séries.</p></div>
              <span className="class-count">{subjects?.length ?? 0} matières</span>
            </div>
            {subjectError && <div className="form-error">Impossible de charger les matières.</div>}
            <div className="subject-list">
              {(subjects ?? []).map((subject) => <div className="subject-row" key={subject.id}>
                <div><strong>{subject.name}</strong><span>Code : {subject.code ?? "—"}</span></div>
                <span className="subject-coefficient">Coef. {Number(subject.coefficient).toLocaleString("fr-FR")}</span>
              </div>)}
            </div>
            <p className="setup-hint">Le coefficient 1 est une valeur initiale technique. Les coefficients réels seront définis par classe et par série avant le calcul des moyennes.</p>
          </section>
        </div>
      </section>
    </main>
  );
}
