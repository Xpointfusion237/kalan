-- Academic year 2026-2027 and official trimester dates for the demo school.
create table if not exists public.school_terms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  school_year_id uuid not null,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  position smallint not null,
  created_at timestamptz not null default now(),
  constraint school_terms_dates_check check (ends_on >= starts_on),
  constraint school_terms_school_year_fk foreign key (school_year_id, school_id)
    references public.school_years(id, school_id) on delete cascade,
  constraint school_terms_year_name_key unique (school_year_id, name),
  constraint school_terms_year_position_key unique (school_year_id, position)
);

create index if not exists school_terms_school_id_idx on public.school_terms(school_id);
alter table public.school_terms enable row level security;
drop policy if exists school_terms_access on public.school_terms;
create policy school_terms_access on public.school_terms
  for all to authenticated
  using (private.has_school_role(school_id, array['owner','admin','director','secretary']))
  with check (private.has_school_role(school_id, array['owner','admin','director','secretary']));

create unique index if not exists school_years_one_current_per_school
  on public.school_years(school_id) where is_current;

with target_school as (
  select id from public.schools
  where id = '9e4f2677-eddd-40ea-952e-4149a94f36da'
),
created_year as (
  insert into public.school_years(school_id, name, starts_on, ends_on, is_current)
  select id, '2026-2027', date '2026-09-14', date '2027-07-30', true
  from target_school
  on conflict (school_id, name) do update
    set starts_on = excluded.starts_on,
        ends_on = excluded.ends_on,
        is_current = true
  returning id, school_id
),
term_data(name, starts_on, ends_on, position) as (
  values
    ('1er trimestre', date '2026-09-14', date '2026-12-04', 1::smallint),
    ('2e trimestre', date '2026-12-07', date '2027-03-12', 2::smallint),
    ('3e trimestre', date '2027-03-15', date '2027-06-11', 3::smallint)
)
insert into public.school_terms(school_id, school_year_id, name, starts_on, ends_on, position)
select y.school_id, y.id, t.name, t.starts_on, t.ends_on, t.position
from created_year y cross join term_data t
on conflict (school_year_id, name) do update
  set starts_on = excluded.starts_on,
      ends_on = excluded.ends_on,
      position = excluded.position;

with target_school as (
  select id from public.schools where id = '9e4f2677-eddd-40ea-952e-4149a94f36da'
),
subject_catalog(name, code) as (
  values
    ('Français','FR'),
    ('Mathématiques','MATH'),
    ('Anglais','ANG'),
    ('Histoire-Géographie','HG'),
    ('Éducation aux Droits Humains et à la Citoyenneté','EDHC'),
    ('Sciences de la Vie et de la Terre','SVT'),
    ('Physique-Chimie','PC'),
    ('Éducation Physique et Sportive','EPS'),
    ('Arts plastiques','ART'),
    ('Éducation musicale','MUS'),
    ('Informatique et technologies numériques','INFO'),
    ('Philosophie','PHILO'),
    ('Espagnol','ESP'),
    ('Allemand','ALL'),
    ('Éducation préscolaire / activités d’éveil','EVEIL')
)
insert into public.subjects(school_id, name, code, coefficient)
select s.id, c.name, c.code, 1
from target_school s cross join subject_catalog c
on conflict (school_id, name) do nothing;
