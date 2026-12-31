import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

async function assignTeacherAction(formData: FormData) {
  "use server";
  const classroomId = String(formData.get("classroom_id") ?? "");
  const subjectId = String(formData.get("subject_id") ?? "");
  const staffId = String(formData.get("teacher_staff_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(classroomId) || !/^[0-9a-f-]{36}$/i.test(subjectId)) {
    redirect("/dashboard/teaching?status=invalid");
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");
  const { data: membership } = await supabase.from("school_memberships")
    .select("school_id, role").eq("user_id", user.id).eq("is_active", true)
    .in("role", ["owner", "admin", "director"]).limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");

  let teacherId: string | null = null;
  if (staffId !== "none") {
    if (!/^[0-9a-f-]{36}$/i.test(staffId)) redirect("/dashboard/teaching?status=invalid");
    const { data: teacher } = await supabase.from("staff").select("id")
      .eq("id", staffId).eq("school_id", membership.school_id).eq("status", "active").maybeSingle();
    if (!teacher) redirect("/dashboard/teaching?status=invalid_teacher");
    teacherId = teacher.id;
  }

  const { data: row } = await supabase.from("class_subjects").select("classroom_id")
    .eq("school_id", membership.school_id).eq("classroom_id", classroomId)
    .eq("subject_id", subjectId).maybeSingle();
  if (!row) redirect("/dashboard/teaching?status=invalid");

  const { error } = await supabase.from("class_subjects").update({ teacher_staff_id: teacherId })
    .eq("school_id", membership.school_id).eq("classroom_id", classroomId).eq("subject_id", subjectId);
  if (error) redirect("/dashboard/teaching?status=failed");

  revalidatePath("/dashboard/teaching");
  revalidatePath("/dashboard/classes");
  redirect("/dashboard/teaching?status=saved");
}

export default async function TeachingPage({ searchParams }: {
  searchParams: Promise<{ status?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");
  const { data: membership } = await supabase.from("school_memberships")
    .select("school_id, role, schools(name)").eq("user_id", user.id)
    .eq("is_active", true).limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");

  const canManage = ["owner", "admin", "director"].includes(membership.role);
  const [{ data: assignments, error }, { data: staff }] = await Promise.all([
    supabase.from("class_subjects")
      .select("classroom_id, subject_id, teacher_staff_id, classroom:classrooms(name, education_level, section), subject:subjects(name, code)")
      .eq("school_id", membership.school_id)
      .order("classroom_id"),
    supabase.from("staff")
      .select("id, first_name, last_name, employee_number, job_title, department")
      .eq("school_id", membership.school_id).eq("status", "active")
      .order("last_name").order("first_name")
  ]);

  const teacherMap = new Map((staff ?? []).map((person) => [person.id, person]));
  const groups = new Map<string, { name: string; educationLevel: string; section: string | null; rows: NonNullable<typeof assignments> }>();
  for (const row of assignments ?? []) {
    const classroom = row.classroom as unknown as { name: string; education_level: string; section: string | null } | null;
    if (!classroom) continue;
    const current = groups.get(row.classroom_id) ?? {
      name: classroom.name, educationLevel: classroom.education_level, section: classroom.section, rows: []
    };
    current.rows.push(row);
    groups.set(row.classroom_id, current);
  }
  const school = membership.schools as unknown as { name: string } | null;
  const messages: Record<string, string> = {
    saved: "L’affectation de l’enseignant a été enregistrée.",
    failed: "L’affectation n’a pas été enregistrée. Vérifiez vos droits et réessayez.",
    invalid: "La classe ou la matière sélectionnée n’est pas valide.",
    invalid_teacher: "Cet employé n’est pas actif ou n’appartient pas à cet établissement."
  };

  return (
    <main className="dashboard">
      <aside className="sidebar">
        <Link className="brand" href="/dashboard"><span className="brand-mark">K</span><span>KALAN</span></Link>
        <p className="nav-label">Espace de travail</p>
        <Link className="nav-item" href="/dashboard">Vue générale</Link>
        <Link className="nav-item" href="/dashboard/classes">Classes et niveaux</Link>
        <Link className="nav-item" href="/dashboard/academic">Année et matières</Link>
        <Link className="nav-item" href="/dashboard/students">Élèves</Link>
        <Link className="nav-item" href="/dashboard/staff">Personnel</Link>
        <Link className="nav-item active" href="/dashboard/teaching">Enseignants et affectations</Link>
        <Link className="nav-item" href="/dashboard/timetable">Emploi du temps</Link>
        <Link className="nav-item" href="/dashboard/attendance">Présences et absences</Link>
      </aside>
      <section className="main-area">
        <header className="topbar"><span className="user-chip">{user.email}</span><Link className="logout" href="/dashboard">Retour au tableau de bord</Link></header>
        <div className="content">
          <div className="eyebrow" style={{ color: "var(--teal)" }}>Organisation pédagogique</div>
          <h1>Enseignants et matières</h1>
          <p className="muted">{school?.name ?? "Établissement"} · Affectez un membre du personnel à chaque matière de chaque classe.</p>
          {params.status && messages[params.status] && <div className={params.status === "saved" ? "setup-success" : "form-error"} role="status">{messages[params.status]}</div>}
          {error && <div className="form-error">Les affectations pédagogiques n’ont pas pu être chargées.</div>}
          {!canManage && <div className="info-card">La gestion des affectations est réservée à la direction et aux administrateurs.</div>}
          {canManage && !assignments?.length && !error && <div className="info-card"><strong>Aucune matière affectée aux classes.</strong><p className="muted">Commencez par configurer les matières dans Classes et niveaux.</p><Link href="/dashboard/classes">Configurer les classes et les matières →</Link></div>}
          {canManage && [...groups.entries()].map(([classId, group]) => (
            <section className="info-card" key={classId} style={{ marginBottom: 16 }}>
              <div className="class-group-heading">
                <h3>{group.name}</h3>
                <span className="class-count">{group.rows.length} matières</span>
              </div>
              {group.section && <p className="muted">{group.section}</p>}
              <div className="term-list">
                {group.rows.map((row) => {
                  const subject = row.subject as unknown as { name: string; code: string | null } | null;
                  const currentTeacher = row.teacher_staff_id ? teacherMap.get(row.teacher_staff_id) : null;
                  return (
                    <div className="term-row" key={row.subject_id}>
                      <div style={{ flex: 1 }}>
                        <strong>{subject?.name ?? "Matière"}</strong>
                        <span>{currentTeacher ? `Enseignant : ${currentTeacher.last_name} ${currentTeacher.first_name}` : "Aucun enseignant affecté"}</span>
                      </div>
                      <form action={assignTeacherAction} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <input type="hidden" name="classroom_id" value={row.classroom_id} />
                        <input type="hidden" name="subject_id" value={row.subject_id} />
                        <select name="teacher_staff_id" defaultValue={row.teacher_staff_id ?? "none"} aria-label={`Enseignant pour ${subject?.name ?? "la matière"}`}>
                          <option value="none">Non affecté</option>
                          {(staff ?? []).map((person) => (
                            <option key={person.id} value={person.id}>
                              {person.last_name} {person.first_name} · {person.job_title ?? person.department ?? person.employee_number}
                            </option>
                          ))}
                        </select>
                        <button className="primary-btn" type="submit">Enregistrer</button>
                      </form>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
          {canManage && <p className="setup-hint">La liste reprend les membres du personnel actifs. Vérifiez que la fonction de la personne correspond bien à un poste d’enseignant avant de l’affecter. Une même personne peut enseigner plusieurs matières ou classes.</p>}
          <p className="setup-hint"><Link href="/dashboard/classes">Gérer les matières et les classes →</Link> · <Link href="/dashboard/staff">Gérer le personnel →</Link></p>
        </div>
      </section>
    </main>
  );
}
