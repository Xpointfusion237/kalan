import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
};

async function uploadStaffDocument(formData: FormData) {
  "use server";
  const staffId = String(formData.get("staff_id") ?? "");
  const kind = String(formData.get("kind") ?? "");
  const fileValue = formData.get("file");
  if (!/^[0-9a-f-]{36}$/i.test(staffId) || !(fileValue instanceof File) || fileValue.size === 0) {
    redirect(`/dashboard/staff/${staffId}?status=invalid`);
  }

  const isPhoto = kind === "photo";
  const extension = isPhoto ? PHOTO_TYPES[fileValue.type] : fileValue.type === "application/pdf" ? "pdf" : null;
  const maxBytes = isPhoto ? 5 * 1024 * 1024 : 10 * 1024 * 1024;
  if (!extension || fileValue.size > maxBytes) {
    redirect(`/dashboard/staff/${staffId}?status=invalid_file`);
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");
  const { data: membership } = await supabase.from("school_memberships")
    .select("school_id, role").eq("user_id", user.id).eq("is_active", true)
    .in("role", ["owner", "admin", "hr_manager"]).limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");

  const { data: person } = await supabase.from("staff").select("id")
    .eq("id", staffId).eq("school_id", membership.school_id).maybeSingle();
  if (!person) redirect("/dashboard/staff");

  const path = `${membership.school_id}/${staffId}/${kind}-${crypto.randomUUID()}.${extension}`;
  const bucket = "kalan-staff-private";
  const { error: uploadError } = await supabase.storage.from(bucket).upload(path, fileValue, {
    contentType: fileValue.type,
    cacheControl: "3600",
    upsert: false
  });
  if (uploadError) redirect(`/dashboard/staff/${staffId}?status=upload_failed`);

  const field = isPhoto ? "photo_path" : "contract_path";
  const { error: updateError } = await supabase.from("staff").update({ [field]: path })
    .eq("id", staffId).eq("school_id", membership.school_id);
  if (updateError) {
    await supabase.storage.from(bucket).remove([path]);
    redirect(`/dashboard/staff/${staffId}?status=save_failed`);
  }
  revalidatePath("/dashboard/staff");
  revalidatePath(`/dashboard/staff/${staffId}`);
  redirect(`/dashboard/staff/${staffId}?status=uploaded`);
}

export default async function StaffDetailPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/dashboard/staff");

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");
  const { data: membership } = await supabase.from("school_memberships")
    .select("school_id, role, schools(name)").eq("user_id", user.id)
    .eq("is_active", true).limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");

  const { data: person } = await supabase.from("staff")
    .select("id, employee_number, first_name, last_name, job_title, department, phone, email, date_hired, status, photo_path, contract_path")
    .eq("id", id).eq("school_id", membership.school_id).maybeSingle();
  if (!person) redirect("/dashboard/staff");

  const canUpload = ["owner", "admin", "hr_manager"].includes(membership.role);
  let photoUrl: string | null = null;
  let contractUrl: string | null = null;
  if (person.photo_path) {
    const { data } = await supabase.storage.from("kalan-staff-private").createSignedUrl(person.photo_path, 300);
    photoUrl = data?.signedUrl ?? null;
  }
  if (person.contract_path) {
    const { data } = await supabase.storage.from("kalan-staff-private").createSignedUrl(person.contract_path, 300);
    contractUrl = data?.signedUrl ?? null;
  }

  const messages: Record<string, string> = {
    uploaded: "Document enregistré dans le stockage privé.",
    invalid: "Fichier manquant ou dossier invalide.",
    invalid_file: "Format ou taille non autorisé. Photo : JPG, PNG ou WEBP (5 Mo max). Contrat : PDF (10 Mo max).",
    upload_failed: "Le téléversement a échoué. Vérifiez votre connexion et réessayez.",
    save_failed: "Le fichier a été envoyé mais son rattachement au dossier a échoué. Le fichier temporaire a été supprimé."
  };
  const school = membership.schools as unknown as { name: string } | null;

  return (
    <main className="dashboard">
      <aside className="sidebar">
        <Link className="brand" href="/dashboard"><span className="brand-mark">K</span><span>KALAN</span></Link>
        <p className="nav-label">Espace de travail</p>
        <Link className="nav-item" href="/dashboard">Vue générale</Link>
        <Link className="nav-item" href="/dashboard/classes">Classes et niveaux</Link>
        <Link className="nav-item" href="/dashboard/academic">Année et matières</Link>
        <span className="nav-item">Élèves</span>
        <Link className="nav-item active" href="/dashboard/staff">Personnel</Link>
      </aside>
      <section className="main-area">
        <header className="topbar"><span className="user-chip">{user.email}</span><Link className="logout" href="/dashboard/staff">Retour au personnel</Link></header>
        <div className="content">
          <div className="eyebrow" style={{ color: "var(--teal)" }}>Dossier individuel · {school?.name ?? "Établissement"}</div>
          <h1>{person.last_name} {person.first_name}</h1>
          <p className="muted">{person.employee_number} · {person.job_title ?? "Fonction non renseignée"} · {person.status === "active" ? "Actif" : person.status === "on_leave" ? "En congé" : "Sorti"}</p>
          {query.status && messages[query.status] && <div className={query.status === "uploaded" ? "setup-success" : "form-error"} role="status">{messages[query.status]}</div>}
          <section className="info-card">
            <h3>Informations professionnelles</h3>
            <div className="term-list">
              <div className="term-row"><strong>Service</strong><span>{person.department ?? "Non renseigné"}</span></div>
              <div className="term-row"><strong>Téléphone</strong><span>{person.phone ?? "Non renseigné"}</span></div>
              <div className="term-row"><strong>E-mail</strong><span>{person.email ?? "Non renseigné"}</span></div>
              <div className="term-row"><strong>Prise de fonction</strong><span>{person.date_hired ?? "Non renseignée"}</span></div>
            </div>
          </section>
          <section className="info-card">
            <h3>Photo professionnelle</h3>
            {photoUrl ? <img src={photoUrl} alt="Photo du membre du personnel" style={{ width: 150, height: 150, objectFit: "cover", borderRadius: 12 }} /> : <p className="muted">Aucune photo enregistrée.</p>}
            {canUpload && <form action={uploadStaffDocument} className="setup-form" encType="multipart/form-data">
              <input type="hidden" name="staff_id" value={person.id} />
              <input type="hidden" name="kind" value="photo" />
              <div className="field"><label htmlFor="staff-photo">Ajouter / remplacer la photo (JPG, PNG, WEBP · 5 Mo max)</label><input id="staff-photo" name="file" type="file" accept="image/jpeg,image/png,image/webp" required /></div>
              <button className="primary-btn" type="submit">Enregistrer la photo</button>
            </form>}
          </section>
          <section className="info-card">
            <h3>Contrat de travail</h3>
            {contractUrl ? <p><Link href={contractUrl} target="_blank">Consulter le contrat PDF</Link></p> : <p className="muted">Aucun contrat enregistré.</p>}
            {canUpload && <form action={uploadStaffDocument} className="setup-form" encType="multipart/form-data">
              <input type="hidden" name="staff_id" value={person.id} />
              <input type="hidden" name="kind" value="contract" />
              <div className="field"><label htmlFor="staff-contract">Ajouter / remplacer le contrat (PDF · 10 Mo max)</label><input id="staff-contract" name="file" type="file" accept="application/pdf" required /></div>
              <button className="primary-btn" type="submit">Enregistrer le contrat</button>
            </form>}
            {!canUpload && <p className="muted">L’ajout des documents est réservé aux responsables autorisés des ressources humaines.</p>}
          </section>
        </div>
      </section>
    </main>
  );
}
