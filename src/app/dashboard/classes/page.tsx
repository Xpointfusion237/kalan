import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const levelLabels: Record<string, string> = {
  preschool: "Préscolaire",
  primary: "Primaire",
  secondary: "Secondaire",
  other: "Autre"
};

const levelOrder = ["preschool", "primary", "secondary", "other"];

export default async function ClassesPage() {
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

  const [{ data: classrooms, error }, { data: classSubjects, error: subjectsError }] = await Promise.all([
    supabase
      .from("classrooms")
      .select("id, name, education_level, section, capacity")
      .eq("school_id", membership.school_id)
      .order("education_level")
      .order("name")
      .order("section"),
    supabase
      .from("class_subjects")
      .select("classroom_id, subject:subjects(name, code)")
      .eq("school_id", membership.school_id)
  ]);

  const subjectsByClass = new Map<string, { name: string; code: string | null }[]>();
  for (const row of classSubjects ?? []) {
    const subject = row.subject as unknown as { name: string; code: string | null } | null;
    if (!subject) continue;
    const current = subjectsByClass.get(row.classroom_id) ?? [];
    current.push(subject);
    subjectsByClass.set(row.classroom_id, current);
  }

  const grouped = levelOrder.map((level) => ({
    key: level,
    label: levelLabels[level],
    items: (classrooms ?? []).filter((item) => item.education_level === level)
  })).filter((group) => group.items.length > 0);

  const school = membership.schools as unknown as { name: string; address: string | null } | null;

  return (
    <main className="dashboard">
      <aside className="sidebar">
        <Link className="brand" href="/dashboard"><span className="brand-mark">K</span><span>KALAN</span></Link>
        <p className="nav-label">Espace de travail</p>
        <Link className="nav-item" href="/dashboard">Vue générale</Link>
        <Link className="nav-item active" href="/dashboard/classes">Classes et niveaux</Link>
        <Link className="nav-item" href="/dashboard/academic">Année et matières</Link>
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
          <Link className="logout" href="/dashboard">Retour au tableau de bord</Link>
        </header>
        <div className="content">
          <div className="eyebrow" style={{ color: "var(--teal)" }}>Configuration pédagogique</div>
          <h1>Classes et niveaux</h1>
          <p className="muted">{school?.name ?? "Établissement"} · {school?.address ?? "Côte d’Ivoire"}</p>
          <div className="class-summary">
            <div className="class-summary-number">{classrooms?.length ?? 0}</div>
            <div><strong>Classes préparées</strong><p className="muted">Structure scolaire de référence, modifiable selon l’offre réelle de l’établissement.</p></div>
          </div>
          {error && <div className="form-error">Impossible de charger les classes. Actualisez la page.</div>}
          {subjectsError && <div className="form-error">Les matières des classes n’ont pas pu être chargées.</div>}
          {!classrooms?.length && !error && <div className="info-card">Aucune classe n’est encore configurée.</div>}
          <div className="class-groups">
            {grouped.map((group) => (
              <section className="info-card class-group" key={group.key}>
                <div className="class-group-heading">
                  <h3>{group.label}</h3>
                  <span className="class-count">{group.items.length} classes</span>
                </div>
                <div className="class-grid">
                  {group.items.map((item) => {
                    const subjects = subjectsByClass.get(item.id) ?? [];
                    return (
                      <div className="class-tile" key={item.id}>
                        <strong>{item.name}</strong>
                        {item.section && <span>{item.section === "Collège" ? "Collège" : `Série ${item.section}`}</span>}
                        {!item.section && <span>Classe standard</span>}
                        <small style={{ display: "block", marginTop: "8px", lineHeight: 1.5 }}>
                          {subjects.length ? `Matières : ${subjects.map((subject) => subject.name).join(" · ")}` : "Aucune matière affectée"}
                        </small>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
          <p className="setup-hint">Les matières affectées sont affichées pour chaque classe. Les effectifs et affectations d’enseignants seront configurés dans les étapes suivantes. Aucune donnée d’élève n’a été créée.</p>
        </div>
      </section>
    </main>
  );
}
