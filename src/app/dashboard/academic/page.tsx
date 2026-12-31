import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

async function createAcademicYearAction(formData: FormData) {
  "use server";

  const name = String(formData.get("name") ?? "").trim();
  const startsOn = String(formData.get("starts_on") ?? "");
  const endsOn = String(formData.get("ends_on") ?? "");
  const termDates = [1, 2, 3].map((n) => ({
    name: ["1er trimestre", "2e trimestre", "3e trimestre"][n - 1],
    starts_on: String(formData.get(`term_${n}_start`) ?? ""),
    ends_on: String(formData.get(`term_${n}_end`) ?? ""),
    position: n
  }));

  if (!name || !startsOn || !endsOn || endsOn < startsOn ||
      termDates.some((term) => !term.starts_on || !term.ends_on ||
        term.ends_on < term.starts_on || term.starts_on < startsOn || term.ends_on > endsOn)) {
    redirect("/dashboard/academic?year=invalid");
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: membership } = await supabase
    .from("school_memberships")
    .select("school_id, role")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .in("role", ["owner", "admin", "director", "secretary"])
    .limit(1)
    .maybeSingle();

  if (!membership) redirect("/dashboard");

  const { data: year, error } = await supabase
    .from("school_years")
    .insert({
      school_id: membership.school_id,
      name,
      starts_on: startsOn,
      ends_on: endsOn,
      is_current: false
    })
    .select("id")
    .single();

  if (error || !year) {
    console.error("KALAN academic year creation failed:", error?.code);
    redirect("/dashboard/academic?year=failed");
  }

  const { error: termsError } = await supabase.from("school_terms").insert(
    termDates.map((term) => ({
      school_id: membership.school_id,
      school_year_id: year.id,
      ...term
    }))
  );

  if (termsError) {
    await supabase.from("school_years").delete().eq("id", year.id).eq("school_id", membership.school_id);
    console.error("KALAN terms creation failed:", termsError.code);
    redirect("/dashboard/academic?year=failed");
  }

  revalidatePath("/dashboard/academic");
  redirect("/dashboard/academic?year=created");
}

async function updateAcademicYearAction(formData: FormData) {
  "use server";

  const yearId = String(formData.get("year_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const startsOn = String(formData.get("starts_on") ?? "");
  const endsOn = String(formData.get("ends_on") ?? "");
  const termDates = [1, 2, 3].map((n) => ({
    id: String(formData.get(`term_${n}_id`) ?? ""),
    name: ["1er trimestre", "2e trimestre", "3e trimestre"][n - 1],
    starts_on: String(formData.get(`term_${n}_start`) ?? ""),
    ends_on: String(formData.get(`term_${n}_end`) ?? ""),
    position: n
  }));

  if (!yearId || !name || !startsOn || !endsOn || endsOn < startsOn ||
      termDates.some((term) => !term.starts_on || !term.ends_on ||
        term.ends_on < term.starts_on || term.starts_on < startsOn || term.ends_on > endsOn)) {
    redirect("/dashboard/academic?year=invalid");
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: membership } = await supabase
    .from("school_memberships")
    .select("school_id")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .in("role", ["owner", "admin", "director", "secretary"])
    .limit(1)
    .maybeSingle();

  if (!membership) redirect("/dashboard");

  const { error } = await supabase.from("school_years")
    .update({ name, starts_on: startsOn, ends_on: endsOn })
    .eq("id", yearId)
    .eq("school_id", membership.school_id);

  if (error) {
    console.error("KALAN academic year update failed:", error.code);
    redirect("/dashboard/academic?year=failed");
  }

  for (const term of termDates) {
    const { error: termError } = await supabase.from("school_terms")
      .update({ name: term.name, starts_on: term.starts_on, ends_on: term.ends_on, position: term.position })
      .eq("id", term.id)
      .eq("school_year_id", yearId)
      .eq("school_id", membership.school_id);
    if (termError) {
      console.error("KALAN term update failed:", termError.code);
      redirect("/dashboard/academic?year=failed");
    }
  }

  revalidatePath("/dashboard/academic");
  redirect("/dashboard/academic?year=updated");
}

export default async function AcademicPage({
  searchParams
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const params = await searchParams;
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

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Abidjan" });
  const [{ data: years, error: yearError }, { data: subjects, error: subjectError }] = await Promise.all([
    supabase.from("school_years")
      .select("id, name, starts_on, ends_on, is_current")
      .eq("school_id", membership.school_id)
      .order("starts_on", { ascending: false }),
    supabase.from("subjects")
      .select("id, name, code, coefficient, target_levels, target_series")
      .eq("school_id", membership.school_id)
      .order("name")
  ]);

  // The active year is derived from its configured date range, not a hard-coded September date.
  const year = (years ?? []).find((item) => item.starts_on <= today && item.ends_on >= today) ?? null;
  const { data: terms, error: termsError } = year
    ? await supabase.from("school_terms")
        .select("id, name, starts_on, ends_on, position")
        .eq("school_id", membership.school_id)
        .eq("school_year_id", year.id)
        .order("position")
    : { data: [], error: null };

  const school = membership.schools as unknown as { name: string; address: string | null } | null;
  const levelNames: Record<string, string> = {
    preschool: "Préscolaire", primary: "Primaire", secondary: "Secondaire"
  };
  const canManage = ["owner", "admin", "director", "secretary"].includes(membership.role);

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

          {params.year === "created" && <div className="setup-success" role="status">La nouvelle année scolaire et ses trois trimestres ont été enregistrés. KALAN l’activera automatiquement à sa date de début.</div>}
          {params.year === "updated" && <div className="setup-success" role="status">Les dates de l’année scolaire ont été mises à jour.</div>}
          {}
          {params.year === "invalid" && <div className="form-error" role="alert">Vérifiez le nom et les dates : chaque trimestre doit être compris dans les dates de l’année scolaire.</div>}
          {params.year === "failed" && <div className="form-error" role="alert">L’enregistrement n’a pas abouti. Vérifiez les dates et les droits de votre compte.</div>}

          <section className="info-card academic-year-card">
            <div className="academic-title-row">
              <div><h3>Année scolaire active</h3><p className="muted">Sélection automatique selon les dates définies par l’établissement.</p></div>
              {year && <span className="class-count">En cours</span>}
            </div>
            {yearError && <div className="form-error">Impossible de lire les années scolaires.</div>}
            {year ? <>
              <div className="academic-date-range"><strong>{year.name}</strong><span>{new Date(year.starts_on + "T00:00:00").toLocaleDateString("fr-FR")} — {new Date(year.ends_on + "T00:00:00").toLocaleDateString("fr-FR")}</span></div>
              {termsError && <div className="form-error">Impossible de charger les trimestres.</div>}
              <div className="term-list">
                {(terms ?? []).map((term) => <div className="term-row" key={term.id}>
                  <div><strong>{term.name}</strong><span>{new Date(term.starts_on + "T00:00:00").toLocaleDateString("fr-FR")} au {new Date(term.ends_on + "T00:00:00").toLocaleDateString("fr-FR")}</span></div>
                  <span className="term-index">T{term.position}</span>
                </div>)}
              </div>
              {canManage && (terms ?? []).length === 3 && <form action={updateAcademicYearAction} className="setup-form">
                <h4>Modifier les dates de cette année</h4>
                <input type="hidden" name="year_id" value={year.id} />
                <div className="setup-fields">
                  <div className="field"><label htmlFor="active-year-name">Nom de l’année</label><input id="active-year-name" name="name" defaultValue={year.name} required maxLength={40} /></div>
                  <div className="field"><label htmlFor="active-year-start">Date de début</label><input id="active-year-start" name="starts_on" type="date" defaultValue={year.starts_on} required /></div>
                  <div className="field"><label htmlFor="active-year-end">Date de fin</label><input id="active-year-end" name="ends_on" type="date" defaultValue={year.ends_on} required /></div>
                </div>
                {(terms ?? []).map((term) => <div className="setup-fields" key={term.id}>
                  <input type="hidden" name={`term_${term.position}_id`} value={term.id} />
                  <div className="field"><label htmlFor={`active-term-${term.position}-start`}>{term.name} — début</label><input id={`active-term-${term.position}-start`} name={`term_${term.position}_start`} type="date" defaultValue={term.starts_on} required /></div>
                  <div className="field"><label htmlFor={`active-term-${term.position}-end`}>Fin du trimestre</label><input id={`active-term-${term.position}-end`} name={`term_${term.position}_end`} type="date" defaultValue={term.ends_on} required /></div>
                </div>)}
                <button className="primary-btn" type="submit">Enregistrer les nouvelles dates</button>
              </form>}
            </> : <p className="muted">Aucune année scolaire ne couvre la date du jour. Préparez la prochaine année ci-dessous avec les dates fixées par votre établissement.</p>}
            {!!years?.length && <div className="setup-hint">Années enregistrées : {years.map((item) => item.name).join(" · ")}</div>}
          </section>

          {canManage && <section className="info-card">
            <h3>Préparer une année scolaire</h3>
            <p className="muted">Les dates sont libres. La nouvelle année devient active automatiquement le jour de son début, sans modifier les années précédentes.</p>
            <form action={createAcademicYearAction} className="setup-form">
              <div className="setup-fields">
                <div className="field"><label htmlFor="year-name">Nom de l’année</label><input id="year-name" name="name" placeholder="Ex. 2027-2028" required maxLength={40} /></div>
                <div className="field"><label htmlFor="year-start">Date de début</label><input id="year-start" name="starts_on" type="date" required /></div>
                <div className="field"><label htmlFor="year-end">Date de fin</label><input id="year-end" name="ends_on" type="date" required /></div>
              </div>
              <h4>Dates des trimestres</h4>
              {[1, 2, 3].map((n) => <div className="setup-fields" key={n}>
                <div className="field"><label htmlFor={`term-${n}-start`}>{n === 1 ? "1er" : n === 2 ? "2e" : "3e"} trimestre — début</label><input id={`term-${n}-start`} name={`term_${n}_start`} type="date" required /></div>
                <div className="field"><label htmlFor={`term-${n}-end`}>Fin du trimestre</label><input id={`term-${n}-end`} name={`term_${n}_end`} type="date" required /></div>
              </div>)}
              <button className="primary-btn" type="submit">Enregistrer l’année scolaire</button>
            </form>
          </section>}

          <section className="info-card">
            <div className="academic-title-row">
              <div><h3>Catalogue des matières</h3><p className="muted">Catalogue organisé par niveau ; les matières restent à affecter aux classes de l’établissement.</p></div>
              <span className="class-count">{subjects?.length ?? 0} matières</span>
            </div>
            {subjectError && <div className="form-error">Impossible de charger les matières.</div>}
            <div className="subject-list">
              {(subjects ?? []).map((subject) => {
                const levels = (subject.target_levels ?? []) as string[];
                const series = (subject.target_series ?? []) as string[];
                return <div className="subject-row" key={subject.id}>
                  <div><strong>{subject.name}</strong><span>Code : {subject.code ?? "—"} · {levels.map((level) => levelNames[level] ?? level).join(", ") || "À classer"}{series.length ? ` · Séries : ${series.join(", ")}` : ""}</span></div>
                  <span className="subject-coefficient">Coef. {Number(subject.coefficient).toLocaleString("fr-FR")}</span>
                </div>;
              })}
            </div>
            <p className="setup-hint">EPS et EDHC sont inclus dans le catalogue. Les matières propres aux filières techniques ou aux séries doivent être vérifiées et activées selon les formations réellement proposées par l’établissement. Les coefficients restent à configurer avant le calcul des moyennes.</p>
          </section>
        </div>
      </section>
    </main>
  );
}
