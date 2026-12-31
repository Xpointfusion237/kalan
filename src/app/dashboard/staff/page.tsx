import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

async function createStaffAction(formData: FormData) {
  "use server";
  const firstName = String(formData.get("first_name") ?? "").trim();
  const lastName = String(formData.get("last_name") ?? "").trim();
  const employeeNumber = String(formData.get("employee_number") ?? "").trim();
  const jobTitle = String(formData.get("job_title") ?? "").trim();
  const department = String(formData.get("department") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const dateHired = String(formData.get("date_hired") ?? "").trim();

  if (!firstName || !lastName || !employeeNumber || firstName.length > 100 || lastName.length > 100 || employeeNumber.length > 40) {
    redirect("/dashboard/staff?status=invalid");
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect("/dashboard/staff?status=invalid");
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");
  const { data: membership } = await supabase.from("school_memberships")
    .select("school_id, role").eq("user_id", user.id).eq("is_active", true)
    .in("role", ["owner", "admin", "director", "hr_manager"]).limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");

  const { error } = await supabase.from("staff").insert({
    school_id: membership.school_id,
    employee_number: employeeNumber,
    first_name: firstName,
    last_name: lastName,
    job_title: jobTitle || null,
    department: department || null,
    phone: phone || null,
    email: email || null,
    date_hired: dateHired || null,
    status: "active"
  });
  if (error) {
    redirect(error.code === "23505" ? "/dashboard/staff?status=duplicate" : "/dashboard/staff?status=failed");
  }
  revalidatePath("/dashboard/staff");
  redirect("/dashboard/staff?status=created");
}

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");
  const { data: membership } = await supabase.from("school_memberships")
    .select("school_id, role, schools(name)")
    .eq("user_id", user.id).eq("is_active", true).limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");

  const canManage = ["owner", "admin", "director", "hr_manager"].includes(membership.role);
  const { data: staff, error } = await supabase.from("staff")
    .select("id, employee_number, first_name, last_name, job_title, department, phone, email, date_hired, status")
    .eq("school_id", membership.school_id)
    .order("last_name").order("first_name");
  const school = membership.schools as unknown as { name: string } | null;
  const messages: Record<string, string> = {
    created: "Le dossier du membre du personnel a été créé.",
    duplicate: "Ce matricule existe déjà dans cet établissement.",
    invalid: "Vérifiez les champs obligatoires et le format de l’adresse e-mail.",
    failed: "Le dossier n’a pas pu être créé. Vérifiez les droits et réessayez."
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
        <Link className="nav-item active" href="/dashboard/staff">Personnel</Link>
        <Link className="nav-item" href="/dashboard/teaching">Enseignants et affectations</Link>
        <span className="nav-item">Pédagogie</span>
        <span className="nav-item">Finances</span>
        <span className="nav-item">Ressources humaines</span>
      </aside>
      <section className="main-area">
        <header className="topbar"><span className="user-chip">{user.email}</span><Link className="logout" href="/dashboard">Retour au tableau de bord</Link></header>
        <div className="content">
          <div className="eyebrow" style={{ color: "var(--teal)" }}>Administration du personnel</div>
          <h1>Personnel</h1>
          <p className="muted">{school?.name ?? "Établissement"} · Dossiers du personnel et informations professionnelles.</p>
          {params.status && messages[params.status] && <div className={params.status === "created" ? "setup-success" : "form-error"} role="status">{messages[params.status]}</div>}
          {error && <div className="form-error">Impossible de charger les dossiers du personnel.</div>}
          <div className="class-summary"><div className="class-summary-number">{staff?.length ?? 0}</div><div><strong>Membres du personnel enregistrés</strong><p className="muted">Aucun compte de connexion n’est créé automatiquement lors de l’ajout d’un dossier.</p></div></div>
          {canManage && (
            <section className="info-card">
              <h3>Ajouter un membre du personnel</h3>
              <p className="muted">Saisissez les informations disponibles. Les documents et photos seront ajoutés dans une étape dédiée avec stockage privé.</p>
              <form action={createStaffAction} className="setup-form">
                <div className="setup-fields">
                  <div className="field"><label htmlFor="employee_number">Matricule *</label><input id="employee_number" name="employee_number" required maxLength={40} placeholder="Ex. : PER-001" /></div>
                  <div className="field"><label htmlFor="job_title">Fonction</label><input id="job_title" name="job_title" maxLength={120} placeholder="Ex. : Enseignant" /></div>
                  <div className="field"><label htmlFor="first_name">Prénom(s) *</label><input id="first_name" name="first_name" required maxLength={100} /></div>
                  <div className="field"><label htmlFor="last_name">Nom *</label><input id="last_name" name="last_name" required maxLength={100} /></div>
                  <div className="field"><label htmlFor="department">Service / département</label><input id="department" name="department" maxLength={100} placeholder="Ex. : Primaire" /></div>
                  <div className="field"><label htmlFor="phone">Téléphone</label><input id="phone" name="phone" type="tel" maxLength={30} /></div>
                  <div className="field"><label htmlFor="email">Adresse e-mail</label><input id="email" name="email" type="email" maxLength={255} /></div>
                  <div className="field"><label htmlFor="date_hired">Date de prise de fonction</label><input id="date_hired" name="date_hired" type="date" /></div>
                </div>
                <button className="primary-btn" type="submit">Enregistrer le dossier</button>
              </form>
            </section>
          )}
          <section className="info-card">
            <h3>Liste du personnel</h3>
            {!staff?.length && !error && <p className="muted">Aucun membre du personnel enregistré pour le moment.</p>}
            {!!staff?.length && <div className="term-list">
              {staff.map((person) => (
                <div className="term-row" key={person.id}>
                  <div><strong><Link href={`/dashboard/staff/${person.id}`}>{person.last_name} {person.first_name}</Link></strong><span>{person.employee_number} · {person.job_title ?? "Fonction non renseignée"}{person.department ? " · " + person.department : ""}</span><span>{person.phone ?? "Téléphone non renseigné"}{person.email ? " · " + person.email : ""}</span><span><Link href={`/dashboard/staff/${person.id}`}>Ouvrir le dossier et les documents →</Link></span></div>
                  <span className="term-index">{person.status === "active" ? "Actif" : person.status === "on_leave" ? "En congé" : "Sorti"}</span>
                </div>
              ))}
            </div>}
          </section>
        </div>
      </section>
    </main>
  );
}
