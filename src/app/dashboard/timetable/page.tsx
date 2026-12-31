import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const days = [{value:1,label:"Lundi"},{value:2,label:"Mardi"},{value:3,label:"Mercredi"},{value:4,label:"Jeudi"},{value:5,label:"Vendredi"},{value:6,label:"Samedi"}];
const uuid = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

async function managerContext() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");
  const { data: membership } = await supabase.from("school_memberships").select("school_id,role")
    .eq("user_id",user.id).eq("is_active",true).in("role",["owner","admin","director"]).limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");
  return {supabase,membership};
}

async function saveTimetableAction(formData: FormData) {
  "use server";
  const id = String(formData.get("id") ?? "");
  const [classroomId,subjectId] = String(formData.get("assignment") ?? "").split("|");
  const weekday = Number(formData.get("weekday"));
  const startTime = String(formData.get("start_time") ?? "");
  const endTime = String(formData.get("end_time") ?? "");
  const room = String(formData.get("room") ?? "").trim();
  const requestedTeacher = String(formData.get("teacher_staff_id") ?? "assigned");
  if (!uuid.test(classroomId ?? "") || !uuid.test(subjectId ?? "") || (id && !uuid.test(id))
    || !Number.isInteger(weekday) || weekday < 1 || weekday > 6
    || !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime)
    || endTime <= startTime || room.length > 60) redirect("/dashboard/timetable?status=invalid");

  const {supabase,membership} = await managerContext();
  const {data: assignment} = await supabase.from("class_subjects").select("teacher_staff_id")
    .eq("school_id",membership.school_id).eq("classroom_id",classroomId).eq("subject_id",subjectId).maybeSingle();
  if (!assignment) redirect("/dashboard/timetable?status=invalid");

  let teacherId: string | null = assignment.teacher_staff_id;
  if (requestedTeacher === "none") teacherId = null;
  else if (requestedTeacher !== "assigned") {
    if (!uuid.test(requestedTeacher)) redirect("/dashboard/timetable?status=invalid");
    const {data: teacher} = await supabase.from("staff").select("id").eq("id",requestedTeacher)
      .eq("school_id",membership.school_id).eq("status","active").maybeSingle();
    if (!teacher) redirect("/dashboard/timetable?status=invalid");
    teacherId = teacher.id;
  }
  const values = {school_id:membership.school_id,classroom_id:classroomId,subject_id:subjectId,
    teacher_staff_id:teacherId,weekday,start_time:startTime,end_time:endTime,room:room || null};
  let error;
  if (id) {
    const {data: existing} = await supabase.from("class_timetables").select("id")
      .eq("id",id).eq("school_id",membership.school_id).maybeSingle();
    if (!existing) redirect("/dashboard/timetable?status=invalid");
    ({error} = await supabase.from("class_timetables").update(values).eq("id",id).eq("school_id",membership.school_id));
  } else {
    ({error} = await supabase.from("class_timetables").insert(values));
  }
  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("déjà") || msg.includes("already") || msg.includes("occupé") || msg.includes("réservée"))
      redirect("/dashboard/timetable?status=conflict");
    redirect("/dashboard/timetable?status=failed");
  }
  revalidatePath("/dashboard/timetable");
  redirect("/dashboard/timetable?status=saved");
}

async function deleteTimetableAction(formData: FormData) {
  "use server";
  const id = String(formData.get("id") ?? "");
  if (!uuid.test(id)) redirect("/dashboard/timetable?status=invalid");
  const {supabase,membership} = await managerContext();
  const {error} = await supabase.from("class_timetables").delete().eq("id",id).eq("school_id",membership.school_id);
  if (error) redirect("/dashboard/timetable?status=failed");
  revalidatePath("/dashboard/timetable");
  redirect("/dashboard/timetable?status=deleted");
}

export default async function TimetablePage({searchParams}:{searchParams:Promise<{status?:string}>}) {
  const params = await searchParams;
  const supabase = await createClient();
  const {data:{user}} = await supabase.auth.getUser();
  if (!user) redirect("/");
  const {data:membership} = await supabase.from("school_memberships").select("school_id,role,schools(name)")
    .eq("user_id",user.id).eq("is_active",true).limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");
  const canManage = ["owner","admin","director"].includes(membership.role);
  const [{data:assignments,error:assignmentError},{data:staff},{data:entries,error:entriesError}] = await Promise.all([
    supabase.from("class_subjects").select("classroom_id,subject_id,teacher_staff_id,classroom:classrooms(name),subject:subjects(name)")
      .eq("school_id",membership.school_id).order("classroom_id"),
    supabase.from("staff").select("id,first_name,last_name,employee_number,job_title")
      .eq("school_id",membership.school_id).eq("status","active").order("last_name").order("first_name"),
    supabase.from("class_timetables").select("id,classroom_id,subject_id,teacher_staff_id,weekday,start_time,end_time,room")
      .eq("school_id",membership.school_id).order("weekday").order("start_time")
  ]);
  const staffMap = new Map((staff ?? []).map(person => [person.id,person]));
  const assignmentMap = new Map((assignments ?? []).map(row => {
    const classroom = row.classroom as unknown as {name:string}|null;
    const subject = row.subject as unknown as {name:string}|null;
    return [row.classroom_id+"|"+row.subject_id,{classroomId:row.classroom_id,subjectId:row.subject_id,
      teacherId:row.teacher_staff_id,classroom:classroom?.name ?? "Classe",subject:subject?.name ?? "Matière"}] as const;
  }));
  const school = membership.schools as unknown as {name:string}|null;
  const messages:Record<string,string> = {
    saved:"Le cours a été enregistré dans l’emploi du temps.",deleted:"Le cours a été supprimé.",
    conflict:"Créneau impossible : la classe, l’enseignant ou la salle est déjà occupé(e).",
    invalid:"Vérifiez la classe, la matière, le jour et les horaires.",
    failed:"L’opération n’a pas abouti. Vérifiez vos droits puis réessayez."
  };
  return <main className="dashboard">
    <aside className="sidebar">
      <Link className="brand" href="/dashboard"><span className="brand-mark">K</span><span>KALAN</span></Link>
      <p className="nav-label">Espace de travail</p>
      <Link className="nav-item" href="/dashboard">Vue générale</Link>
      <Link className="nav-item" href="/dashboard/classes">Classes et niveaux</Link>
      <Link className="nav-item" href="/dashboard/academic">Année et matières</Link>
      <Link className="nav-item" href="/dashboard/teaching">Enseignants et affectations</Link>
      <Link className="nav-item active" href="/dashboard/timetable">Emploi du temps</Link>
      <Link className="nav-item" href="/dashboard/staff">Personnel</Link>
    </aside>
    <section className="main-area">
      <header className="topbar"><span className="user-chip">{user.email}</span><Link className="logout" href="/dashboard">Retour au tableau de bord</Link></header>
      <div className="content">
        <div className="eyebrow" style={{color:"var(--teal)"}}>Organisation pédagogique</div>
        <h1>Emploi du temps</h1>
        <p className="muted">{school?.name ?? "Établissement"} · Planifiez les cours du lundi au samedi.</p>
        {params.status && messages[params.status] && <div className={["saved","deleted"].includes(params.status)?"setup-success":"form-error"} role="status">{messages[params.status]}</div>}
        {assignmentError && <div className="form-error">Impossible de charger les matières affectées aux classes.</div>}
        {entriesError && <div className="form-error">Impossible de charger l’emploi du temps.</div>}
        {!canManage && <div className="info-card">La consultation de l’emploi du temps est disponible. Sa modification est réservée à la direction et aux administrateurs.</div>}
        {canManage && <section className="info-card" style={{marginBottom:20}}>
          <h3>Ajouter un cours</h3>
          {!assignments?.length ? <p className="muted">Aucune matière n’est affectée aux classes. Configurez d’abord les matières et les enseignants.</p>
          : <form action={saveTimetableAction} style={{display:"grid",gap:12,maxWidth:680}}>
            <label style={{display:"grid",gap:6}}><span>Classe et matière *</span><select name="assignment" required defaultValue="">
              <option value="" disabled>Choisir une classe et une matière</option>
              {[...assignmentMap.entries()].map(([key,item])=><option key={key} value={key}>{item.classroom} — {item.subject}</option>)}
            </select></label>
            <label style={{display:"grid",gap:6}}><span>Enseignant</span><select name="teacher_staff_id" defaultValue="assigned">
              <option value="assigned">Enseignant affecté à la matière</option><option value="none">Non défini</option>
              {(staff ?? []).map(person=><option key={person.id} value={person.id}>{person.last_name} {person.first_name} · {person.job_title ?? person.employee_number}</option>)}
            </select></label>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:12}}>
              <label style={{display:"grid",gap:6}}><span>Jour *</span><select name="weekday" defaultValue="1">{days.map(day=><option key={day.value} value={day.value}>{day.label}</option>)}</select></label>
              <label style={{display:"grid",gap:6}}><span>Début *</span><input name="start_time" type="time" required defaultValue="08:00"/></label>
              <label style={{display:"grid",gap:6}}><span>Fin *</span><input name="end_time" type="time" required defaultValue="09:00"/></label>
            </div>
            <label style={{display:"grid",gap:6}}><span>Salle (facultatif)</span><input name="room" maxLength={60} placeholder="Ex. : Salle A1"/></label>
            <button className="primary-btn" type="submit">Ajouter au planning</button>
          </form>}
        </section>}
        <section className="info-card" style={{marginBottom:20}}>
          <div className="class-group-heading"><h3>Planning hebdomadaire</h3><span className="class-count">{entries?.length ?? 0} cours</span></div>
          {!entries?.length && !entriesError && <p className="muted">Aucun cours planifié pour le moment.</p>}
          {days.map(day=>{
            const dayEntries=(entries ?? []).filter(entry=>entry.weekday===day.value);
            if (!dayEntries.length) return null;
            return <section key={day.value} style={{marginTop:16}}>
              <h4 style={{marginBottom:8}}>{day.label}</h4>
              <div className="term-list">{dayEntries.map(entry=>{
                const key=entry.classroom_id+"|"+entry.subject_id;
                const assignment=assignmentMap.get(key);
                const teacher=entry.teacher_staff_id?staffMap.get(entry.teacher_staff_id):null;
                const fmt=(value:string)=>value.slice(0,5);
                return <div className="term-row" key={entry.id} style={{alignItems:"flex-start"}}>
                  <div style={{flex:1,minWidth:180}}>
                    <strong>{fmt(entry.start_time)} – {fmt(entry.end_time)} · {assignment?.classroom ?? "Classe"}</strong>
                    <span>{assignment?.subject ?? "Matière"}{teacher?" · "+teacher.last_name+" "+teacher.first_name:" · Enseignant non défini"}{entry.room?" · "+entry.room:""}</span>
                  </div>
                  {canManage && <details><summary style={{cursor:"pointer",color:"var(--teal)",fontWeight:600}}>Modifier</summary>
                    <form action={saveTimetableAction} style={{display:"grid",gap:8,minWidth:220,paddingTop:10}}>
                      <input type="hidden" name="id" value={entry.id}/>
                      <label style={{display:"grid",gap:4}}><span>Classe et matière</span><select name="assignment" defaultValue={key}>{[...assignmentMap.entries()].map(([optionKey,item])=><option key={optionKey} value={optionKey}>{item.classroom} — {item.subject}</option>)}</select></label>
                      <label style={{display:"grid",gap:4}}><span>Enseignant</span><select name="teacher_staff_id" defaultValue={entry.teacher_staff_id ?? "none"}><option value="none">Non défini</option>{(staff ?? []).map(person=><option key={person.id} value={person.id}>{person.last_name} {person.first_name}</option>)}</select></label>
                      <label style={{display:"grid",gap:4}}><span>Jour</span><select name="weekday" defaultValue={String(entry.weekday)}>{days.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
                      <label style={{display:"grid",gap:4}}><span>Début</span><input type="time" name="start_time" required defaultValue={fmt(entry.start_time)}/></label>
                      <label style={{display:"grid",gap:4}}><span>Fin</span><input type="time" name="end_time" required defaultValue={fmt(entry.end_time)}/></label>
                      <label style={{display:"grid",gap:4}}><span>Salle</span><input name="room" maxLength={60} defaultValue={entry.room ?? ""}/></label>
                      <button className="primary-btn" type="submit">Enregistrer les changements</button>
                    </form>
                    <form action={deleteTimetableAction} style={{marginTop:8}}><input type="hidden" name="id" value={entry.id}/><button className="logout" type="submit">Supprimer ce cours</button></form>
                  </details>}
                </div>;
              })}</div>
            </section>;
          })}
        </section>
        <p className="setup-hint">KALAN empêche les chevauchements pour une même classe, un même enseignant ou une même salle. Les horaires sont ceux de l’établissement (Africa/Abidjan).</p>
        <p className="setup-hint"><Link href="/dashboard/teaching">Gérer les affectations des enseignants →</Link> · <Link href="/dashboard/classes">Gérer les classes et matières →</Link></p>
      </div>
    </section>
  </main>;
}
