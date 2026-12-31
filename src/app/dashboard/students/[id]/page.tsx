import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const IMAGE_TYPES: Record<string,string> = {"image/jpeg":"jpg","image/png":"png","image/webp":"webp"};
const DOCUMENT_TYPES = ["extrait_naissance","certificat_scolarite","bulletin","piece_identite","autre"];

async function updateStudentAction(formData: FormData) {
  "use server";
  const id = String(formData.get("student_id") ?? "");
  const firstName = String(formData.get("first_name") ?? "").trim();
  const lastName = String(formData.get("last_name") ?? "").trim();
  const dateOfBirth = String(formData.get("date_of_birth") ?? "").trim();
  const gender = String(formData.get("gender") ?? "unspecified");
  const address = String(formData.get("address") ?? "").trim();
  const status = String(formData.get("status") ?? "active");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !firstName || !lastName || firstName.length > 100 || lastName.length > 100 ||
      !["female","male","other","unspecified"].includes(gender) ||
      !["active","transferred","graduated","withdrawn","suspended"].includes(status) ||
      (dateOfBirth && !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth))) redirect(`/dashboard/students/${id}?status=invalid`);

  const supabase = await createClient();
  const {data:{user}} = await supabase.auth.getUser();
  if (!user) redirect("/");
  const {data:membership} = await supabase.from("school_memberships").select("school_id,role")
    .eq("user_id",user.id).eq("is_active",true).in("role",["owner","admin","director","secretary"]).limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");
  const {error} = await supabase.from("students").update({
    first_name:firstName,last_name:lastName,date_of_birth:dateOfBirth || null,
    gender,address:address || null,status
  }).eq("id",id).eq("school_id",membership.school_id);
  if (error) redirect(`/dashboard/students/${id}?status=failed`);
  revalidatePath("/dashboard/students");
  revalidatePath(`/dashboard/students/${id}`);
  revalidatePath("/dashboard/attendance");
  redirect(`/dashboard/students/${id}?status=saved`);
}

async function uploadStudentFile(formData: FormData) {
  "use server";
  const id = String(formData.get("student_id") ?? "");
  const kind = String(formData.get("kind") ?? "");
  const file = formData.get("file");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !(file instanceof File) || !file.size) redirect(`/dashboard/students/${id}?status=invalid_file`);
  const isPhoto = kind === "photo";
  const extension = isPhoto ? IMAGE_TYPES[file.type] : (file.type === "application/pdf" ? "pdf" : IMAGE_TYPES[file.type]);
  const maxSize = isPhoto ? 5 * 1024 * 1024 : 10 * 1024 * 1024;
  const documentType = String(formData.get("document_type") ?? "autre");
  if (!extension || file.size > maxSize || (!isPhoto && !DOCUMENT_TYPES.includes(documentType))) redirect(`/dashboard/students/${id}?status=invalid_file`);

  const supabase = await createClient();
  const {data:{user}} = await supabase.auth.getUser();
  if (!user) redirect("/");
  const {data:membership} = await supabase.from("school_memberships").select("school_id,role")
    .eq("user_id",user.id).eq("is_active",true).in("role",["owner","admin","director","secretary"]).limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");
  const {data:student} = await supabase.from("students").select("id")
    .eq("id",id).eq("school_id",membership.school_id).maybeSingle();
  if (!student) redirect("/dashboard/students");

  const path = `${membership.school_id}/${id}/${isPhoto ? "photo" : "document"}-${crypto.randomUUID()}.${extension}`;
  const bucket = "kalan-student-files";
  const {error:uploadError} = await supabase.storage.from(bucket).upload(path,file,{
    contentType:file.type,cacheControl:"3600",upsert:false
  });
  if (uploadError) redirect(`/dashboard/students/${id}?status=upload_failed`);

  if (isPhoto) {
    const {error} = await supabase.from("students").update({photo_path:path}).eq("id",id).eq("school_id",membership.school_id);
    if (error) {
      await supabase.storage.from(bucket).remove([path]);
      redirect(`/dashboard/students/${id}?status=save_failed`);
    }
  } else {
    const {error} = await supabase.from("school_documents").insert({
      school_id:membership.school_id,owner_type:"student",owner_id:id,
      document_type:documentType,storage_path:path,uploaded_by:user.id
    });
    if (error) {
      await supabase.storage.from(bucket).remove([path]);
      redirect(`/dashboard/students/${id}?status=save_failed`);
    }
  }
  revalidatePath(`/dashboard/students/${id}`);
  redirect(`/dashboard/students/${id}?status=uploaded`);
}

export default async function StudentDetailPage({params,searchParams}:{
  params:Promise<{id:string}>;
  searchParams:Promise<{status?:string}>;
}) {
  const {id} = await params;
  const query = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/dashboard/students");
  const supabase = await createClient();
  const {data:{user}} = await supabase.auth.getUser();
  if (!user) redirect("/");
  const {data:membership} = await supabase.from("school_memberships").select("school_id,role,schools(name)")
    .eq("user_id",user.id).eq("is_active",true).limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");
  const [{data:student},{data:enrollment},{data:guardianLinks},{data:documents}] = await Promise.all([
    supabase.from("students").select("id,admission_number,first_name,last_name,date_of_birth,gender,address,status,photo_path")
      .eq("id",id).eq("school_id",membership.school_id).maybeSingle(),
    supabase.from("enrollments").select("id,school_year:school_years(name),classroom:classrooms(name),enrolled_on,status")
      .eq("student_id",id).eq("school_id",membership.school_id).order("enrolled_on",{ascending:false}),
    supabase.from("student_guardians").select("relationship,is_primary,guardian:guardians(full_name,phone,email)")
      .eq("student_id",id).eq("school_id",membership.school_id),
    supabase.from("school_documents").select("id,document_type,storage_path,created_at")
      .eq("owner_type","student").eq("owner_id",id).eq("school_id",membership.school_id).order("created_at",{ascending:false})
  ]);
  if (!student) redirect("/dashboard/students");
  const canManage = ["owner","admin","director","secretary"].includes(membership.role);
  let photoUrl:string|null = null;
  if (student.photo_path) {
    const {data} = await supabase.storage.from("kalan-student-files").createSignedUrl(student.photo_path,300);
    photoUrl = data?.signedUrl ?? null;
  }
  const documentRows = await Promise.all((documents ?? []).map(async (doc) => {
    const {data} = await supabase.storage.from("kalan-student-files").createSignedUrl(doc.storage_path,300);
    return {...doc,url:data?.signedUrl ?? null};
  }));
  const messages:Record<string,string> = {
    saved:"Les informations de l’élève ont été mises à jour.",
    uploaded:"Le fichier a été enregistré dans le stockage privé.",
    invalid:"Vérifiez les champs saisis.",
    invalid_file:"Format ou taille non autorisé. Photo : JPG, PNG ou WEBP (5 Mo max). Document : PDF, JPG, PNG ou WEBP (10 Mo max).",
    upload_failed:"Le téléversement du fichier a échoué.",
    save_failed:"Le fichier n’a pas pu être rattaché au dossier. Le fichier temporaire a été supprimé.",
    failed:"La mise à jour n’a pas abouti."
  };
  const school = membership.schools as unknown as {name:string}|null;
  const guardianItems = (guardianLinks ?? []).map((row:any) => ({...row,guardian:row.guardian as {full_name:string;phone:string|null;email:string|null}|null}));
  const enrollmentItems = (enrollment ?? []) as any[];
  const documentLabels:Record<string,string> = {
    extrait_naissance:"Extrait de naissance",certificat_scolarite:"Certificat de scolarité",
    bulletin:"Bulletin",piece_identite:"Pièce d’identité",autre:"Autre document"
  };
  return (
    <main className="dashboard">
      <aside className="sidebar">
        <Link className="brand" href="/dashboard"><span className="brand-mark">K</span><span>KALAN</span></Link>
        <p className="nav-label">Espace de travail</p>
        <Link className="nav-item" href="/dashboard">Vue générale</Link>
        <Link className="nav-item active" href="/dashboard/students">Élèves</Link>
        <Link className="nav-item" href="/dashboard/classes">Classes et niveaux</Link>
        <Link className="nav-item" href="/dashboard/attendance">Présences et absences</Link>
        <Link className="nav-item" href="/dashboard/staff">Personnel</Link>
      </aside>
      <section className="main-area">
        <header className="topbar"><span className="user-chip">{user.email}</span><Link className="logout" href="/dashboard/students">Retour à la liste</Link></header>
        <div className="content">
          <div className="eyebrow" style={{color:"var(--teal)"}}>Dossier scolaire · {school?.name ?? "Établissement"}</div>
          <h1>{student.last_name} {student.first_name}</h1>
          <p className="muted">Matricule : {student.admission_number}</p>
          {query.status && messages[query.status] && <div className={["saved","uploaded"].includes(query.status) ? "setup-success" : "form-error"} role="status">{messages[query.status]}</div>}
          <section className="info-card">
            <div style={{display:"flex",gap:"18px",alignItems:"center",flexWrap:"wrap"}}>
              {photoUrl ? <img src={photoUrl} alt="Photo de l’élève" style={{width:112,height:112,objectFit:"cover",borderRadius:12}} /> :
                <div style={{width:112,height:112,borderRadius:12,background:"var(--surface-muted, #eef2f3)",display:"grid",placeItems:"center",fontSize:32,fontWeight:700}}>{student.first_name.slice(0,1)}{student.last_name.slice(0,1)}</div>}
              <div><h3>Photo d’identité</h3><p className="muted">Image privée accessible uniquement aux utilisateurs autorisés de l’établissement.</p>
                {canManage && <form action={uploadStudentFile} encType="multipart/form-data" style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
                  <input type="hidden" name="student_id" value={id}/><input type="hidden" name="kind" value="photo"/>
                  <input type="file" name="file" accept="image/jpeg,image/png,image/webp" required/>
                  <button className="primary-btn" type="submit">Envoyer la photo</button>
                </form>}
              </div>
            </div>
          </section>
          {canManage && <section className="info-card">
            <h3>Informations personnelles</h3>
            <form action={updateStudentAction} className="setup-form">
              <input type="hidden" name="student_id" value={id}/>
              <div className="setup-fields">
                <div className="field"><label htmlFor="first_name">Prénom(s) *</label><input id="first_name" name="first_name" defaultValue={student.first_name} required maxLength={100}/></div>
                <div className="field"><label htmlFor="last_name">Nom *</label><input id="last_name" name="last_name" defaultValue={student.last_name} required maxLength={100}/></div>
                <div className="field"><label htmlFor="date_of_birth">Date de naissance</label><input id="date_of_birth" name="date_of_birth" type="date" defaultValue={student.date_of_birth ?? ""}/></div>
                <div className="field"><label htmlFor="gender">Sexe</label><select id="gender" name="gender" defaultValue={student.gender ?? "unspecified"}><option value="unspecified">Non précisé</option><option value="male">Masculin</option><option value="female">Féminin</option><option value="other">Autre</option></select></div>
                <div className="field"><label htmlFor="address">Adresse / quartier</label><input id="address" name="address" defaultValue={student.address ?? ""} maxLength={250}/></div>
                <div className="field"><label htmlFor="status">Statut</label><select id="status" name="status" defaultValue={student.status}><option value="active">Actif</option><option value="transferred">Transféré</option><option value="graduated">Diplômé</option><option value="withdrawn">Retiré</option><option value="suspended">Suspendu</option></select></div>
              </div>
              <button className="primary-btn" type="submit">Enregistrer les modifications</button>
            </form>
          </section>}
          <section className="info-card">
            <h3>Inscriptions scolaires</h3>
            {!enrollmentItems.length && <p className="muted">Aucune inscription enregistrée.</p>}
            {enrollmentItems.map((row:any) => <div className="term-row" key={row.id}><div><strong>{row.classroom?.name ?? "Classe"}</strong><span>{row.school_year?.name ?? "Année scolaire"} · Inscrit le {row.enrolled_on}</span></div><span className="term-index">{row.status}</span></div>)}
          </section>
          <section className="info-card">
            <h3>Responsables légaux</h3>
            {!guardianItems.length && <p className="muted">Aucun responsable légal renseigné pour cet élève.</p>}
            {guardianItems.map((row:any,i:number) => <div className="term-row" key={i}><div><strong>{row.guardian?.full_name ?? "Responsable"}</strong><span>{row.relationship ?? "Lien non précisé"} · {row.guardian?.phone ?? "Téléphone non renseigné"}</span></div><span className="term-index">{row.is_primary ? "Principal" : ""}</span></div>)}
          </section>
          {canManage && <section className="info-card">
            <h3>Ajouter un document au dossier</h3>
            <p className="muted">Les fichiers restent privés. Formats acceptés : PDF, JPG, PNG et WEBP (10 Mo maximum).</p>
            <form action={uploadStudentFile} encType="multipart/form-data" className="setup-form">
              <input type="hidden" name="student_id" value={id}/><input type="hidden" name="kind" value="document"/>
              <div className="setup-fields">
                <div className="field"><label htmlFor="document_type">Type de document</label><select id="document_type" name="document_type">{DOCUMENT_TYPES.map((type) => <option key={type} value={type}>{documentLabels[type]}</option>)}</select></div>
                <div className="field"><label htmlFor="file">Fichier</label><input id="file" type="file" name="file" accept="application/pdf,image/jpeg,image/png,image/webp" required/></div>
              </div>
              <button className="primary-btn" type="submit">Ajouter au dossier</button>
            </form>
            <h3 style={{marginTop:20}}>Documents enregistrés</h3>
            {!documentRows.length && <p className="muted">Aucun document ajouté.</p>}
            {documentRows.map((doc) => <div className="term-row" key={doc.id}><div><strong>{documentLabels[doc.document_type] ?? doc.document_type}</strong><span>{new Date(doc.created_at).toLocaleDateString("fr-FR")}</span>{doc.url && <span><a href={doc.url} target="_blank" rel="noreferrer">Ouvrir le document sécurisé ↗</a></span>}</div></div>)}
          </section>}
        </div>
      </section>
    </main>
  );
}
