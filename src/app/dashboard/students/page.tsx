import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

async function createStudentAction(formData: FormData) {
  "use server";
  const firstName = String(formData.get("first_name") ?? "").trim();
  const lastName = String(formData.get("last_name") ?? "").trim();
  const admissionNumber = String(formData.get("admission_number") ?? "").trim();
  const dateOfBirth = String(formData.get("date_of_birth") ?? "").trim();
  const gender = String(formData.get("gender") ?? "unspecified");
  const address = String(formData.get("address") ?? "").trim();
  const classroomId = String(formData.get("classroom_id") ?? "");
  const guardianName = String(formData.get("guardian_name") ?? "").trim();
  const guardianPhone = String(formData.get("guardian_phone") ?? "").trim();
  const relationship = String(formData.get("relationship") ?? "").trim();

  if (!firstName || !lastName || !admissionNumber || firstName.length > 100 || lastName.length > 100 || admissionNumber.length > 40 ||
      !["female", "male", "other", "unspecified"].includes(gender) || !/^[0-9a-f-]{36}$/i.test(classroomId)) {
    redirect("/dashboard/students?status=invalid");
  }
  if (dateOfBirth && !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) redirect("/dashboard/students?status=invalid");

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");
  const { data: membership } = await supabase.from("school_memberships")
    .select("school_id,role").eq("user_id", user.id).eq("is_active", true)
    .in("role", ["owner", "admin", "director", "secretary"]).limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");

  const [{ data: classroom }, { data: year }] = await Promise.all([
    supabase.from("classrooms").select("id").eq("id", classroomId).eq("school_id", membership.school_id).maybeSingle(),
    supabase.from("school_years").select("id,starts_on,ends_on").eq("school_id", membership.school_id).eq("is_current", true).maybeSingle()
  ]);
  if (!classroom || !year) redirect("/dashboard/students?status=setup");

  const { data: student, error: studentError } = await supabase.from("students").insert({
    school_id: membership.school_id, admission_number: admissionNumber,
    first_name: firstName, last_name: lastName, date_of_birth: dateOfBirth || null,
    gender, address: address || null, status: "active"
  }).select("id").single();
  if (studentError || !student) redirect(studentError?.code === "23505" ? "/dashboard/students?status=duplicate" : "/dashboard/students?status=failed");

  const { error: enrollmentError } = await supabase.from("enrollments").insert({
    school_id: membership.school_id, student_id: student.id, school_year_id: year.id,
    classroom_id: classroomId, enrolled_on: new Date().toISOString().slice(0, 10), status: "enrolled"
  });
  if (enrollmentError) {
    await supabase.from("students").delete().eq("id", student.id).eq("school_id", membership.school_id);
    redirect(enrollmentError.code === "23505" ? "/dashboard/students?status=enrolled" : "/dashboard/students?status=failed");
  }

  if (guardianName) {
    const { data: guardian, error: guardianError } = await supabase.from("guardians").insert({
      school_id: membership.school_id, full_name: guardianName,
      phone: guardianPhone || null
    }).select("id").single();
    if (!guardianError && guardian) {
      await supabase.from("student_guardians").insert({
        school_id: membership.school_id, student_id: student.id, guardian_id: guardian.id,
        relationship: relationship || null, is_primary: true
      });
    }
  }

  revalidatePath("/dashboard/students");
  revalidatePath("/dashboard/attendance");
  redirect("/dashboard/students?status=created");
}

export default async function StudentsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");
  const { data: membership } = await supabase.from("school_memberships")
    .select("school_id,role,schools(name)").eq("user_id", user.id).eq("is_active", true)
    .limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");

  const canManage = ["owner", "admin", "director", "secretary"].includes(membership.role);
  const [{ data: students, error }, { data: classrooms }, { data: year }] = await Promise.all([
    supabase.from("students").select("id,admission_number,first_name,last_name,date_of_birth,gender,status")
      .eq("school_id", membership.school_id).order("last_name").order("first_name"),
    supabase.from("classrooms").select("id,name,education_level").eq("school_id", membership.school_id).order("name"),
    supabase.from("school_years").select("id,name").eq("school_id", membership.school_id).eq("is_current", true).maybeSingle()
  ]);
  const { data: enrollments } = year ? await supabase.from("enrollments")
    .select("student_id,classroom:classrooms(name)").eq("school_id", membership.school_id)
    .eq("school_year_id", year.id).eq("status", "enrolled") : { data: [] as any[] };
  const classByStudent = new Map((enrollments ?? []).map((row: any) => [row.student_id, row.classroom?.name ?? "Classe non définie"]));
  const school = membership.schools as unknown as { name: string } | null;
  const messages: Record<string,string> = {
    created: "Le dossier de l’élève et son inscription ont été enregistrés.",
    duplicate: "Ce numéro matricule existe déjà dans cet établissement.",
    enrolled: "Cet élève est déjà inscrit pour l’année scolaire en cours.",
    invalid: "Vérifiez les champs obligatoires, le genre et la classe sélectionnée.",
    setup: "Configurez une année scolaire active et au moins une classe avant d’inscrire un élève.",
    failed: "L’enregistrement n’a pas abouti. Vérifiez les informations et réessayez."
  };
  return (
    <main className="dashboard">
      <aside className="sidebar">
        <Link className="brand" href="/dashboard"><span className="brand-mark">K</span><span>KALAN</span></Link>
        <p className="nav-label">Espace de travail</p>
        <Link className="nav-item" href="/dashboard">Vue générale</Link>
        <Link className="nav-item" href="/dashboard/classes">Classes et niveaux</Link>
        <Link className="nav-item" href="/dashboard/academic">Année et matières</Link>
        <Link className="nav-item active" href="/dashboard/students">Élèves</Link>
        <Link className="nav-item" href="/dashboard/staff">Personnel</Link>
        <Link className="nav-item" href="/dashboard/teaching">Enseignants et affectations</Link>
        <Link className="nav-item" href="/dashboard/timetable">Emploi du temps</Link>
        <Link className="nav-item" href="/dashboard/attendance">Présences et absences</Link>
      </aside>
      <section className="main-area">
        <header className="topbar"><span className="user-chip">{user.email}</span><Link className="logout" href="/dashboard">Retour au tableau de bord</Link></header>
        <div className="content">
          <div className="eyebrow" style={{color:"var(--teal)"}}>Admissions et scolarité</div>
          <h1>Élèves</h1>
          <p className="muted">{school?.name ?? "Établissement"} · Année en cours : {year?.name ?? "non configurée"}</p>
          {params.status && messages[params.status] && <div className={params.status === "created" ? "setup-success" : "form-error"} role="status">{messages[params.status]}</div>}
          {error && <div className="form-error">Impossible de charger la liste des élèves.</div>}
          <div className="class-summary"><div className="class-summary-number">{students?.length ?? 0}</div><div><strong>Élèves enregistrés</strong><p className="muted">Les inscriptions sont rattachées à une classe et à l’année scolaire active.</p></div></div>
          {canManage && <section className="info-card">
            <h3>Nouvelle admission / inscription</h3>
            <p className="muted">Le matricule doit être unique dans l’établissement. Le responsable légal est facultatif et pourra être complété plus tard.</p>
            <form action={createStudentAction} className="setup-form">
              <div className="setup-fields">
                <div className="field"><label htmlFor="admission_number">Matricule élève *</label><input id="admission_number" name="admission_number" required maxLength={40} placeholder="Ex. : ELEV-001" /></div>
                <div className="field"><label htmlFor="classroom_id">Classe pour l’année en cours *</label><select id="classroom_id" name="classroom_id" required defaultValue=""><option value="" disabled>Choisir une classe</option>{(classrooms ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                <div className="field"><label htmlFor="first_name">Prénom(s) *</label><input id="first_name" name="first_name" required maxLength={100} /></div>
                <div className="field"><label htmlFor="last_name">Nom *</label><input id="last_name" name="last_name" required maxLength={100} /></div>
                <div className="field"><label htmlFor="date_of_birth">Date de naissance</label><input id="date_of_birth" name="date_of_birth" type="date" /></div>
                <div className="field"><label htmlFor="gender">Sexe</label><select id="gender" name="gender" defaultValue="unspecified"><option value="unspecified">Non précisé</option><option value="male">Masculin</option><option value="female">Féminin</option><option value="other">Autre</option></select></div>
                <div className="field"><label htmlFor="address">Adresse / quartier</label><input id="address" name="address" maxLength={250} /></div>
              </div>
              <h3>Responsable légal (facultatif)</h3>
              <div className="setup-fields">
                <div className="field"><label htmlFor="guardian_name">Nom complet</label><input id="guardian_name" name="guardian_name" maxLength={160} /></div>
                <div className="field"><label htmlFor="guardian_phone">Téléphone</label><input id="guardian_phone" name="guardian_phone" type="tel" maxLength={30} /></div>
                <div className="field"><label htmlFor="relationship">Lien avec l’élève</label><input id="relationship" name="relationship" maxLength={60} placeholder="Père, mère, tuteur…" /></div>
              </div>
              <button className="primary-btn" type="submit" disabled={!year || !classrooms?.length}>Enregistrer l’élève et son inscription</button>
            </form>
          </section>}
          <section className="info-card">
            <h3>Liste des élèves</h3>
            {!students?.length && !error && <p className="muted">Aucun élève enregistré pour le moment.</p>}
            {!!students?.length && <div className="term-list">{students.map((student) => (
              <div className="term-row" key={student.id}>
                <div><strong><Link href={`/dashboard/students/${student.id}`}>{student.last_name} {student.first_name}</Link></strong>
                  <span>{student.admission_number} · {String(classByStudent.get(student.id) ?? "Non inscrit").replaceAll("undefined","")}</span>
                  <span>{student.date_of_birth ? new Date(student.date_of_birth + "T00:00:00").toLocaleDateString("fr-FR") : "Date de naissance non renseignée"}</span>
                  <span><Link href={`/dashboard/students/${student.id}`}>Ouvrir le dossier élève →</Link></span></div>
                <span className="term-index">{student.status === "active" ? "Actif" : student.status === "transferred" ? "Transféré" : student.status === "graduated" ? "Diplômé" : student.status === "withdrawn" ? "Retiré" : "Suspendu"}</span>
              </div>
            ))}</div>}
          </section>
        </div>
      </section>
    </main>
  );
}
