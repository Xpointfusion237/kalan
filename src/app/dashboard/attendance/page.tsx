import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const statuses = [
  {value:"present",label:"Présent(e)"},
  {value:"absent",label:"Absent(e)"},
  {value:"late",label:"En retard"},
  {value:"excused",label:"Absence justifiée"}
];
const allowedRoles = ["owner","admin","director","secretary"];

async function managerContext() {
  const supabase = await createClient();
  const {data:{user}} = await supabase.auth.getUser();
  if (!user) redirect("/");
  const {data:membership} = await supabase.from("school_memberships")
    .select("school_id,role").eq("user_id",user.id).eq("is_active",true)
    .in("role",allowedRoles).limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");
  return {supabase,user,membership};
}

async function saveAttendanceAction(formData:FormData) {
  "use server";
  const classroomId = String(formData.get("classroom_id") ?? "");
  const attendanceDate = String(formData.get("attendance_date") ?? "");
  const uuid = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;
  if (!uuid.test(classroomId) || !/^\d{4}-\d{2}-\d{2}$/.test(attendanceDate))
    redirect("/dashboard/attendance?status=invalid");

  const {supabase,user,membership} = await managerContext();
  const [{data:classroom},{data:year}] = await Promise.all([
    supabase.from("classrooms").select("id").eq("id",classroomId).eq("school_id",membership.school_id).maybeSingle(),
    supabase.from("school_years").select("id,starts_on,ends_on").eq("school_id",membership.school_id).eq("is_current",true).maybeSingle()
  ]);
  if (!classroom || !year || attendanceDate < year.starts_on || attendanceDate > year.ends_on)
    redirect("/dashboard/attendance?status=invalid");

  const {data:enrollments,error:enrollmentError} = await supabase.from("enrollments")
    .select("student_id").eq("school_id",membership.school_id).eq("classroom_id",classroomId)
    .eq("school_year_id",year.id).eq("status","enrolled");
  if (enrollmentError) redirect("/dashboard/attendance?status=failed");
  const validIds = new Set((enrollments ?? []).map(row=>row.student_id));
  const rows = [...validIds].map(studentId=>{
    const rawStatus = String(formData.get("status_"+studentId) ?? "present");
    const status = statuses.some(option=>option.value===rawStatus)?rawStatus:"present";
    const note = String(formData.get("note_"+studentId) ?? "").trim().slice(0,300);
    return {school_id:membership.school_id,student_id:studentId,classroom_id:classroomId,
      attendance_date:attendanceDate,status,note:note || null,recorded_by:user.id};
  });
  if (!rows.length) redirect("/dashboard/attendance?status=empty");
  const {error} = await supabase.from("attendance").upsert(rows,{onConflict:"student_id,attendance_date"});
  if (error) redirect("/dashboard/attendance?status=failed");
  revalidatePath("/dashboard/attendance");
  redirect("/dashboard/attendance?classroom="+classroomId+"&date="+attendanceDate+"&status=saved");
}

export default async function AttendancePage({searchParams}:{searchParams:Promise<{classroom?:string;date?:string;status?:string}>}) {
  const params = await searchParams;
  const {supabase,user,membership} = await managerContext();
  const today = new Date().toLocaleDateString("en-CA",{timeZone:"Africa/Abidjan"});
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)?params.date:today;
  const [{data:school},{data:classrooms},{data:year}] = await Promise.all([
    supabase.from("schools").select("name").eq("id",membership.school_id).maybeSingle(),
    supabase.from("classrooms").select("id,name,education_level,section").eq("school_id",membership.school_id).order("education_level").order("name"),
    supabase.from("school_years").select("id,name,starts_on,ends_on").eq("school_id",membership.school_id).eq("is_current",true).maybeSingle()
  ]);
  const selectedClass = (classrooms ?? []).find(item=>item.id===params.classroom) ?? null;
  const dateInYear = !!year && date>=year.starts_on && date<=year.ends_on;
  let students:{id:string;first_name:string;last_name:string;admission_number:string}[] = [];
  let attendanceRows:{student_id:string;status:string;note:string|null}[] = [];
  let loadError = false;
  if (selectedClass && year && dateInYear) {
    const {data:enrollments,error} = await supabase.from("enrollments")
      .select("student_id,student:students(id,first_name,last_name,admission_number)")
      .eq("school_id",membership.school_id).eq("classroom_id",selectedClass.id)
      .eq("school_year_id",year.id).eq("status","enrolled");
    if (error) loadError=true;
    students=(enrollments ?? []).flatMap(row=>{
      const student=row.student as unknown as {id:string;first_name:string;last_name:string;admission_number:string}|null;
      return student?[student]:[];
    }).sort((a,b)=>a.last_name.localeCompare(b.last_name,"fr")||a.first_name.localeCompare(b.first_name,"fr"));
    const {data:records,error:recordsError}=await supabase.from("attendance")
      .select("student_id,status,note").eq("school_id",membership.school_id)
      .eq("classroom_id",selectedClass.id).eq("attendance_date",date);
    if (recordsError) loadError=true;
    attendanceRows=records ?? [];
  }
  const recordsMap=new Map(attendanceRows.map(row=>[row.student_id,row]));
  const summary=attendanceRows.reduce((acc,row)=>{acc[row.status]=(acc[row.status]??0)+1;return acc;},{ } as Record<string,number>);
  const messages:Record<string,string>={
    saved:"Les présences ont été enregistrées.",invalid:"Vérifiez la classe, la date et l’année scolaire en cours.",
    failed:"L’enregistrement a échoué. Vérifiez les inscriptions et les droits d’accès.",
    empty:"Aucun élève inscrit dans cette classe pour l’année scolaire en cours."
  };

  return <main className="dashboard">
    <aside className="sidebar">
      <Link className="brand" href="/dashboard"><span className="brand-mark">K</span><span>KALAN</span></Link>
      <p className="nav-label">Espace de travail</p>
      <Link className="nav-item" href="/dashboard">Vue générale</Link>
      <Link className="nav-item" href="/dashboard/classes">Classes et niveaux</Link>
      <Link className="nav-item" href="/dashboard/academic">Année et matières</Link>
      <Link className="nav-item" href="/dashboard/teaching">Enseignants et affectations</Link>
      <Link className="nav-item" href="/dashboard/timetable">Emploi du temps</Link>
      <Link className="nav-item active" href="/dashboard/attendance">Présences et absences</Link>
      <Link className="nav-item" href="/dashboard/staff">Personnel</Link>
    </aside>
    <section className="main-area">
      <header className="topbar"><span className="user-chip">{user.email}</span><Link className="logout" href="/dashboard">Retour au tableau de bord</Link></header>
      <div className="content">
        <div className="eyebrow" style={{color:"var(--teal)"}}>Suivi des élèves</div>
        <h1>Présences et absences</h1>
        <p className="muted">{school?.name ?? "Établissement"} · {year?.name ?? "Aucune année scolaire active"}</p>
        {params.status && messages[params.status] && <div className={params.status==="saved"?"setup-success":"form-error"} role="status">{messages[params.status]}</div>}
        <section className="info-card" style={{marginBottom:20}}>
          <h3>Sélectionner une classe et une date</h3>
          <form method="get" style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12,alignItems:"end"}}>
            <label style={{display:"grid",gap:6}}><span>Classe</span><select name="classroom" required defaultValue={selectedClass?.id ?? ""}>
              <option value="" disabled>Choisir une classe</option>{(classrooms ?? []).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
            </select></label>
            <label style={{display:"grid",gap:6}}><span>Date</span><input type="date" name="date" required defaultValue={date}/></label>
            <button className="primary-btn" type="submit">Afficher la liste</button>
          </form>
          {!year && <p className="form-error" style={{marginTop:12}}>Aucune année scolaire n’est définie comme année en cours. Configurez-la dans Année et matières.</p>}
          {year && !dateInYear && <p className="form-error" style={{marginTop:12}}>La date choisie est en dehors de l’année scolaire {year.name} ({year.starts_on} au {year.ends_on}).</p>}
        </section>
        {selectedClass && year && dateInYear && <>
          <section className="info-card" style={{marginBottom:20}}>
            <div className="class-group-heading"><h3>{selectedClass.name} · {date}</h3><span className="class-count">{students.length} élèves inscrits</span></div>
            <div style={{display:"flex",gap:14,flexWrap:"wrap",marginTop:12}}>
              <span>Présents : <strong>{summary.present ?? 0}</strong></span>
              <span>Absents : <strong>{summary.absent ?? 0}</strong></span>
              <span>En retard : <strong>{summary.late ?? 0}</strong></span>
              <span>Justifiés : <strong>{summary.excused ?? 0}</strong></span>
            </div>
          </section>
          {loadError && <div className="form-error">Impossible de charger les inscriptions ou les pointages.</div>}
          {!loadError && !students.length && <div className="info-card">Aucun élève n’est encore inscrit dans cette classe pour l’année en cours. Ajoutez d’abord les élèves et leurs inscriptions.</div>}
          {!loadError && students.length>0 && <form action={saveAttendanceAction} className="info-card" style={{display:"grid",gap:12}}>
            <input type="hidden" name="classroom_id" value={selectedClass.id}/>
            <input type="hidden" name="attendance_date" value={date}/>
            {students.map((student,index)=>{
              const current=recordsMap.get(student.id);
              return <div key={student.id} className="term-row" style={{display:"grid",gridTemplateColumns:"minmax(160px,1fr) minmax(150px,200px) minmax(160px,1fr)",gap:10,alignItems:"center"}}>
                <div><strong>{index+1}. {student.last_name} {student.first_name}</strong><span>Matricule : {student.admission_number}</span></div>
                <label style={{display:"grid",gap:4}}><span>Statut</span><select name={"status_"+student.id} defaultValue={current?.status ?? "present"}>{statuses.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
                <label style={{display:"grid",gap:4}}><span>Observation (facultatif)</span><input name={"note_"+student.id} maxLength={300} defaultValue={current?.note ?? ""} placeholder="Motif ou précision"/></label>
              </div>;
            })}
            <button className="primary-btn" type="submit">Enregistrer les présences</button>
          </form>}
        </>}
        <p className="setup-hint">Les pointages sont enregistrés par établissement, classe, élève et date. Un nouvel enregistrement pour le même élève et la même date met à jour le pointage existant.</p>
      </div>
    </section>
  </main>;
}
