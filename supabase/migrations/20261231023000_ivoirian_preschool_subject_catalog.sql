-- Align the preschool catalogue with the official Ivorian preschool curriculum.
-- The DPFC identifies six disciplines: Français, Mathématiques, AEM, EDHC, AEC and EPS.

update public.subjects
set name = 'Activités d’Éveil au Milieu (AEM)',
    code = 'AEM',
    target_levels = array['preschool']::text[],
    target_series = '{}'::text[]
where code = 'EVEIL';

update public.subjects
set target_levels = case
  when not ('preschool' = any(target_levels)) then array_prepend('preschool', target_levels)
  else target_levels
end
where code in ('FR','MATH','EDHC','EPS');

insert into public.subjects (school_id, name, code, coefficient, target_levels, target_series)
select s.id, 'Activités d’Expression et de Création (AEC)', 'AEC', 1,
       array['preschool']::text[], '{}'::text[]
from public.schools s
where not exists (
  select 1 from public.subjects x
  where x.school_id = s.id and x.code = 'AEC'
);

create index if not exists subjects_school_levels_idx
  on public.subjects using gin(target_levels);
