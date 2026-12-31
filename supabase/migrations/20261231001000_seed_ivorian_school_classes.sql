-- Standard Ivorian school levels for the KALAN demo establishment.
-- Idempotent: running this migration again will not duplicate classes.
create unique index if not exists classrooms_school_name_section_normalized_key
  on public.classrooms (school_id, name, coalesce(section, ''));

with target_school as (
  select id from public.schools where name = 'Aliman Hamad' and address = 'Bouaké, Côte d’Ivoire'
),
standard_classes(name, education_level, section) as (
  values
    ('Petite Section', 'preschool', null::text),
    ('Moyenne Section', 'preschool', null::text),
    ('Grande Section', 'preschool', null::text),
    ('CP1', 'primary', null::text),
    ('CP2', 'primary', null::text),
    ('CE1', 'primary', null::text),
    ('CE2', 'primary', null::text),
    ('CM1', 'primary', null::text),
    ('CM2', 'primary', null::text),
    ('6e', 'secondary', 'Collège'),
    ('5e', 'secondary', 'Collège'),
    ('4e', 'secondary', 'Collège'),
    ('3e', 'secondary', 'Collège'),
    ('Seconde', 'secondary', 'A'),
    ('Seconde', 'secondary', 'C'),
    ('Seconde', 'secondary', 'D'),
    ('Première', 'secondary', 'A1'),
    ('Première', 'secondary', 'A2'),
    ('Première', 'secondary', 'C'),
    ('Première', 'secondary', 'D'),
    ('Terminale', 'secondary', 'A1'),
    ('Terminale', 'secondary', 'A2'),
    ('Terminale', 'secondary', 'C'),
    ('Terminale', 'secondary', 'D')
)
insert into public.classrooms (school_id, name, education_level, section)
select s.id, c.name, c.education_level, c.section
from target_school s
cross join standard_classes c
on conflict do nothing;
