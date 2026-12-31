-- Flexible school-year calendar and expanded, level-aware subject catalogue.
alter table public.subjects
  add column if not exists target_levels text[] not null default array['preschool','primary','secondary']::text[],
  add column if not exists target_series text[] not null default '{}'::text[];

update public.subjects
set target_levels = case
  when code = 'EVEIL' then array['preschool']::text[]
  when code in ('PHILO','ESP','ALL') then array['secondary']::text[]
  else array['primary','secondary']::text[]
end
where target_levels = array['preschool','primary','secondary']::text[];

insert into public.subjects(school_id,name,code,coefficient,target_levels,target_series)
select s.id,v.name,v.code,1,v.target_levels,v.target_series
from public.schools s
cross join (values
 ('Sciences économiques et sociales','SES',array['secondary']::text[],array['A1','A2','D']::text[]),
 ('Économie générale','ECO',array['secondary']::text[],array['G1','G2','B']::text[]),
 ('Comptabilité','COMPTA',array['secondary']::text[],array['G1','G2','B']::text[]),
 ('Bureautique','BUR',array['secondary']::text[],array['G1','G2','B']::text[]),
 ('Droit','DROIT',array['secondary']::text[],array['A1','A2','G1','G2','B']::text[]),
 ('Latin','LAT',array['secondary']::text[],array['A1']::text[]),
 ('Arabe','ARA',array['secondary']::text[],array['A1','A2','C','D']::text[])
) as v(name,code,target_levels,target_series)
where not exists (
  select 1 from public.subjects x where x.school_id=s.id and x.code=v.code
);

create index if not exists subjects_school_levels_idx
  on public.subjects using gin(target_levels);
