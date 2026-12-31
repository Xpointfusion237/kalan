import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const levelLabels: Record<string, string> = {
  preschool: "Préscolaire",
  primary: "Primaire",
  secondary: "Secondaire",
  other: "Autre"
};

const levelOrder = ["preschool", "primary", "secondary", "other"];


async function saveSchoolProfileAction(formData: FormData) {
  "use server";
  const schoolType = String(formData.get("school_type") ?? "");
  const teachingProfile = String(formData.get("teaching_profile") ?? "");
  const primaryProgram = String(formData.get("primary_program") ?? "");
  const allowedClasses = ["CP1", "CP2", "CE1", "CE2", "CM1", "CM2"];
  const programClasses = [...new Set(formData.getAll("primary_program_classes").map(String))]
    .filter((name) => allowedClasses.includes(name));
  if (!["general", "public", "private", "confessional"].includes(schoolType)
    || !["standard", "franco_arab"].includes(teachingProfile)
    || !["standard", "pnapas"].includes(primaryProgram)
    || (primaryProgram === "pnapas" && programClasses.length === 0)) {
    redirect("/dashboard/classes?profile=invalid");
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");
  const { data: membership } = await supabase.from("school_memberships")
    .select("school_id, role").eq("user_id", user.id).eq("is_active", true)
    .in("role", ["owner", "admin", "director"]).limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");
  const { error } = await supabase.from("schools").update({
    school_type: schoolType,
    teaching_profile: teachingProfile,
    primary_program: primaryProgram,
    primary_program_classes: primaryProgram === "pnapas" ? programClasses : []
  }).eq("id", membership.school_id);
  if (error) redirect("/dashboard/classes?profile=failed");
  revalidatePath("/dashboard/classes");
  redirect("/dashboard/classes?profile=saved");
}

async function createSubjectAction(formData: FormData) {
  "use server";

  const name = String(formData.get("name") ?? "").trim();
  const rawCode = String(formData.get("code") ?? "").trim();
  const targetLevels = [...new Set(formData.getAll("target_levels").map(String))]
    .filter((level) => ["preschool", "primary", "secondary"].includes(level));
  const code = rawCode ? rawCode.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 16) : null;

  if (!name || name.length > 100 || targetLevels.length === 0 || (rawCode && !code)) {
    redirect("/dashboard/classes?catalog=invalid");
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: membership } = await supabase
    .from("school_memberships")
    .select("school_id, role")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .in("role", ["owner", "admin", "director"])
    .limit(1)
    .maybeSingle();

  if (!membership) redirect("/dashboard");

  const { data: duplicate } = await supabase
    .from("subjects")
    .select("id")
    .eq("school_id", membership.school_id)
    .ilike("name", name)
    .limit(1)
    .maybeSingle();

  if (duplicate) redirect("/dashboard/classes?catalog=duplicate");

  const { error } = await supabase.from("subjects").insert({
    school_id: membership.school_id,
    name,
    code,
    target_levels: targetLevels,
    target_series: [],
    coefficient: 1
  });

  if (error) redirect("/dashboard/classes?catalog=failed");

  revalidatePath("/dashboard/classes");
  revalidatePath("/dashboard/academic");
  redirect("/dashboard/classes?catalog=created");
}

async function saveClassSubjectsAction(formData: FormData) {
  "use server";

  const classroomId = String(formData.get("classroom_id") ?? "");
  const requestedIds = [...new Set(formData.getAll("subject_ids").map(String))];
  if (!classroomId) redirect("/dashboard/classes?subjects=invalid");

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: membership } = await supabase
    .from("school_memberships")
    .select("school_id, role")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .in("role", ["owner", "admin", "director"])
    .limit(1)
    .maybeSingle();

  if (!membership) redirect("/dashboard");

  const { data: classroom } = await supabase
    .from("classrooms")
    .select("id, education_level")
    .eq("id", classroomId)
    .eq("school_id", membership.school_id)
    .maybeSingle();

  if (!classroom) redirect("/dashboard/classes?subjects=invalid");

  const { data: available } = await supabase
    .from("subjects")
    .select("id, target_levels")
    .eq("school_id", membership.school_id);

  const validIds = new Set((available ?? [])
    .filter((subject) => ((subject.target_levels ?? []) as string[]).includes(classroom.education_level))
    .map((subject) => subject.id));
  const selectedIds = requestedIds.filter((id) => validIds.has(id));

  const { data: existing, error: readError } = await supabase
    .from("class_subjects")
    .select("subject_id")
    .eq("school_id", membership.school_id)
    .eq("classroom_id", classroomId);

  if (readError) redirect("/dashboard/classes?subjects=failed");

  const existingIds = new Set((existing ?? []).map((row) => row.subject_id));
  const selectedSet = new Set(selectedIds);
  const additions = selectedIds.filter((id) => !existingIds.has(id));
  const removals = [...existingIds].filter((id) => !selectedSet.has(id));

  if (additions.length) {
    const { error } = await supabase.from("class_subjects").insert(
      additions.map((subjectId) => ({
        school_id: membership.school_id,
        classroom_id: classroomId,
        subject_id: subjectId
      }))
    );
    if (error) redirect("/dashboard/classes?subjects=failed");
  }

  if (removals.length) {
    const { error } = await supabase.from("class_subjects")
      .delete()
      .eq("school_id", membership.school_id)
      .eq("classroom_id", classroomId)
      .in("subject_id", removals);
    if (error) redirect("/dashboard/classes?subjects=failed");
  }

  revalidatePath("/dashboard/classes");
  revalidatePath("/dashboard/academic");
  redirect("/dashboard/classes?subjects=saved");
}

export default async function ClassesPage({ searchParams }: { searchParams: Promise<{ subjects?: string; catalog?: string; profile?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: membership } = await supabase
    .from("school_memberships")
    .select("school_id, role, schools(name, address, school_type, teaching_profile, primary_program, primary_program_classes)")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (!membership) redirect("/dashboard");

  const [{ data: classrooms, error }, { data: classSubjects, error: subjectsError }, { data: catalog, error: catalogError }] = await Promise.all([
    supabase
      .from("classrooms")
      .select("id, name, education_level, section, capacity")
      .eq("school_id", membership.school_id)
      .order("education_level")
      .order("name")
      .order("section"),
    supabase
      .from("class_subjects")
      .select("classroom_id, subject_id, subject:subjects(name, code)")
      .eq("school_id", membership.school_id),
    supabase
      .from("subjects")
      .select("id, name, code, target_levels, target_series")
      .eq("school_id", membership.school_id)
      .order("name")
  ]);

  const subjectsByClass = new Map<string, { id: string; name: string; code: string | null }[]>();
  for (const row of classSubjects ?? []) {
    const subject = row.subject as unknown as { name: string; code: string | null } | null;
    if (!subject) continue;
    const current = subjectsByClass.get(row.classroom_id) ?? [];
    current.push({ id: row.subject_id, ...subject });
    subjectsByClass.set(row.classroom_id, current);
  }

  const grouped = levelOrder.map((level) => ({
    key: level,
    label: levelLabels[level],
    items: (classrooms ?? []).filter((item) => item.education_level === level)
  })).filter((group) => group.items.length > 0);

  const school = membership.schools as unknown as { name: string; address: string | null; school_type: string; teaching_profile: string; primary_program: string; primary_program_classes: string[] } | null;
  const canManageSubjects = ["owner", "admin", "director"].includes(membership.role);

  return (
    <main className="dashboard">
      <aside className="sidebar">
        <Link className="brand" href="/dashboard"><span className="brand-mark">K</span><span>KALAN</span></Link>
        <p className="nav-label">Espace de travail</p>
        <Link className="nav-item" href="/dashboard">Vue générale</Link>
        <Link className="nav-item active" href="/dashboard/classes">Classes et niveaux</Link>
        <Link className="nav-item" href="/dashboard/academic">Année et matières</Link>
        <Link className="nav-item" href="/dashboard/teaching">Enseignants et affectations</Link>
        <Link className="nav-item" href="/dashboard/timetable">Emploi du temps</Link>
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
          <Link className="logout" href="/dashboard">Retour au tableau de bord</Link>
        </header>
        <div className="content">
          <div className="eyebrow" style={{ color: "var(--teal)" }}>Configuration pédagogique</div>
          <h1>Classes et niveaux</h1>
          {params.profile === "saved" && <div className="setup-success" role="status">Le profil pédagogique de l’établissement a été enregistré.</div>}
          {params.profile === "failed" && <div className="form-error" role="alert">Le profil pédagogique n’a pas pu être enregistré.</div>}
          {params.profile === "invalid" && <div className="form-error" role="alert">Vérifiez le type d’établissement, le profil et les classes du programme.</div>}
          {params.catalog === "created" && <div className="setup-success" role="status">La matière a été ajoutée au catalogue de l’établissement. Vous pouvez maintenant l’affecter aux classes concernées.</div>}
          {params.catalog === "duplicate" && <div className="form-error" role="alert">Une matière portant déjà ce nom existe dans cet établissement.</div>}
          {params.catalog === "failed" && <div className="form-error" role="alert">La matière n’a pas pu être ajoutée. Vérifiez les informations et vos droits.</div>}
          {params.catalog === "invalid" && <div className="form-error" role="alert">Saisissez un nom de matière et sélectionnez au moins un niveau.</div>}
          {params.subjects === "saved" && <div className="setup-success" role="status">Les matières de la classe ont été enregistrées.</div>}
          {params.subjects === "failed" && <div className="form-error" role="alert">Les affectations n’ont pas été enregistrées. Vérifiez vos droits et réessayez.</div>}
          {params.subjects === "invalid" && <div className="form-error" role="alert">La classe ou les matières sélectionnées ne sont pas valides.</div>}
          {catalogError && <div className="form-error">Le catalogue des matières n’a pas pu être chargé.</div>}
          <p className="muted">{school?.name ?? "Établissement"} · {school?.address ?? "Côte d’Ivoire"}</p>
          {canManageSubjects && (
            <section className="info-card" style={{ marginBottom: "20px" }}>
              <h3>Profil pédagogique de l’établissement</h3>
              <p className="muted">Ces paramètres définissent le cadre pédagogique de l’école. Ils restent modifiables par la direction.</p>
              <form action={saveSchoolProfileAction} style={{ display: "grid", gap: "12px", maxWidth: "620px" }}>
                <label style={{ display: "grid", gap: "6px" }}>
                  <span>Type d’établissement</span>
                  <select name="school_type" defaultValue={school?.school_type ?? "general"}>
                    <option value="general">Général</option><option value="public">Public</option>
                    <option value="private">Privé</option><option value="confessional">Confessionnel</option>
                  </select>
                </label>
                <label style={{ display: "grid", gap: "6px" }}>
                  <span>Profil d’enseignement</span>
                  <select name="teaching_profile" defaultValue={school?.teaching_profile ?? "standard"}>
                    <option value="standard">Classique</option><option value="franco_arab">Franco-arabe</option>
                  </select>
                </label>
                <label style={{ display: "grid", gap: "6px" }}>
                  <span>Programme du primaire</span>
                  <select name="primary_program" defaultValue={school?.primary_program ?? "standard"}>
                    <option value="standard">Programme standard</option><option value="pnapas">PNAPAS</option>
                  </select>
                </label>
                <fieldset style={{ border: "1px solid var(--border, #ddd)", borderRadius: "10px", padding: "12px", display: "grid", gap: "8px" }}>
                  <legend>Classes concernées par le PNAPAS</legend>
                  {["CP1", "CP2", "CE1", "CE2", "CM1", "CM2"].map((className) => (
                    <label key={className} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <input type="checkbox" name="primary_program_classes" value={className} defaultChecked={(school?.primary_program_classes ?? []).includes(className)} />
                      <span>{className}</span>
                    </label>
                  ))}
                </fieldset>
                <button className="primary-btn" type="submit">Enregistrer le profil</button>
              </form>
            </section>
          )}
          {canManageSubjects && (
            <section className="info-card" style={{ marginBottom: "20px" }}>
              <h3>Ajouter une matière</h3>
              <p className="muted">Créez une matière propre à cet établissement, puis choisissez les niveaux où elle pourra être affectée.</p>
              <form action={createSubjectAction} style={{ display: "grid", gap: "12px", maxWidth: "620px" }}>
                <label style={{ display: "grid", gap: "6px" }}>
                  <span>Nom de la matière *</span>
                  <input name="name" type="text" maxLength={100} required placeholder="Ex. : Arabe, Éducation islamique…" />
                </label>
                <label style={{ display: "grid", gap: "6px" }}>
                  <span>Code (facultatif)</span>
                  <input name="code" type="text" maxLength={16} placeholder="Ex. : ARA, EIS" />
                </label>
                <fieldset style={{ border: "1px solid var(--border, #ddd)", borderRadius: "10px", padding: "12px", display: "grid", gap: "8px" }}>
                  <legend>Niveaux concernés *</legend>
                  {Object.entries(levelLabels).filter(([key]) => ["preschool", "primary", "secondary"].includes(key)).map(([key, label]) => (
                    <label key={key} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <input type="checkbox" name="target_levels" value={key} />
                      <span>{label}</span>
                    </label>
                  ))}
                </fieldset>
                <button className="primary-btn" type="submit">Ajouter au catalogue</button>
              </form>
            </section>
          )}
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
                        {canManageSubjects && <details style={{ marginTop: "12px" }}>
                          <summary style={{ cursor: "pointer", color: "var(--teal)", fontWeight: 600 }}>Configurer les matières</summary>
                          <form action={saveClassSubjectsAction} style={{ marginTop: "10px", display: "grid", gap: "8px" }}>
                            <input type="hidden" name="classroom_id" value={item.id} />
                            {(catalog ?? []).filter((subject) => ((subject.target_levels ?? []) as string[]).includes(item.education_level)).map((subject) => (
                              <label key={subject.id} style={{ display: "flex", gap: "8px", alignItems: "flex-start", fontSize: "13px" }}>
                                <input type="checkbox" name="subject_ids" value={subject.id} defaultChecked={subjects.some((assigned) => assigned.id === subject.id)} />
                                <span>{subject.name}{(subject.target_series ?? []).length > 0 ? <small style={{ display: "block", opacity: 0.7 }}>Séries indicatives : {subject.target_series.join(", ")}</small> : null}</span>
                              </label>
                            ))}
                            <button className="primary-btn" type="submit" style={{ marginTop: "6px" }}>Enregistrer les matières</button>
                          </form>
                        </details>}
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
