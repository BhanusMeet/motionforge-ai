-- Accounts and private workout records. Every table has Row Level Security; a person reaches only their own rows.

create schema if not exists private; -- helpers and the admin list; not exposed through the API
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Who may review samples. Rows are added by hand in the SQL editor, never from the app.
create table private.admins (
  user_id uuid primary key references auth.users on delete cascade,
  added_at timestamptz not null default now()
);

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins where user_id = (select auth.uid()))
$$;

create function public.am_i_admin() returns boolean
language sql stable security invoker set search_path = '' as $$ select private.is_admin() $$;

create function private.touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Profiles ------------------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  -- Empty until the person fills in their profile.
  age smallint check (age between 13 and 100),
  height_cm numeric(5, 1) check (height_cm between 100 and 230),
  weight_kg numeric(5, 1) check (weight_kg between 20 and 300),
  experience text check (experience in ('beginner', 'intermediate', 'advanced')),
  training_type text check (training_type in ('strength', 'muscle', 'fitness', 'martial')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles for each row execute function private.touch();

create function private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 40), ''), 'Athlete'));
  return new;
end $$;
create trigger create_profile after insert on auth.users for each row execute function private.create_profile();

-- Workouts ------------------------------------------------------------------------------------------

create table public.workouts (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  started_at timestamptz not null,
  duration_ms integer not null check (duration_ms between 0 and 86400000),
  kcal numeric(7, 2) check (kcal >= 0),
  created_at timestamptz not null default now()
);
create index workouts_by_user on public.workouts (user_id, started_at desc);

create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts on delete cascade,
  position smallint not null default 1,
  exercise_id text not null check (exercise_id ~ '^[a-z][a-z0-9-]{1,39}$'),
  camera_angle text check (camera_angle in ('side', 'front')),
  load_kg numeric(5, 1) check (load_kg > 0 and load_kg <= 500),
  hold_ms integer check (hold_ms >= 0),
  form_score numeric(5, 2) check (form_score between 0 and 100),
  rep_source text not null default 'auto' check (rep_source in ('auto', 'manual')),
  -- One entry per rep: score, faults, measurements, and the person's own correction.
  rep_log jsonb not null default '[]' check (jsonb_typeof(rep_log) = 'array' and pg_column_size(rep_log) < 500000),
  unique (workout_id, position)
);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  workout_exercise_id uuid not null references public.workout_exercises on delete cascade,
  set_number smallint not null check (set_number > 0),
  reps integer not null check (reps between 0 and 10000),
  unique (workout_exercise_id, set_number)
);

alter table private.admins enable row level security; -- no policies: only is_admin() reads it
alter table public.profiles enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sets enable row level security;

create policy "own profile: read" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "own profile: update" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "own workouts: read" on public.workouts for select to authenticated using (user_id = (select auth.uid()));
create policy "own workouts: add" on public.workouts for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own workouts: delete" on public.workouts for delete to authenticated using (user_id = (select auth.uid()));

create policy "own exercises: read" on public.workout_exercises for select to authenticated
  using (exists (select 1 from public.workouts w where w.id = workout_id and w.user_id = (select auth.uid())));
create policy "own exercises: add" on public.workout_exercises for insert to authenticated
  with check (exists (select 1 from public.workouts w where w.id = workout_id and w.user_id = (select auth.uid())));

create policy "own sets: read" on public.workout_sets for select to authenticated
  using (exists (select 1 from public.workout_exercises e join public.workouts w on w.id = e.workout_id
    where e.id = workout_exercise_id and w.user_id = (select auth.uid())));
create policy "own sets: add" on public.workout_sets for insert to authenticated
  with check (exists (select 1 from public.workout_exercises e join public.workouts w on w.id = e.workout_id
    where e.id = workout_exercise_id and w.user_id = (select auth.uid())));

revoke all on public.profiles, public.workouts, public.workout_exercises, public.workout_sets from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, age, height_cm, weight_kg, experience, training_type) on public.profiles to authenticated;
grant select, insert, delete on public.workouts to authenticated;
grant select, insert on public.workout_exercises, public.workout_sets to authenticated;

-- Saves a workout with its exercises and sets in one step. Safe to repeat: a known id is left as it is.
create function public.save_workout(workout jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  new_id uuid := (workout ->> 'id')::uuid;
  item jsonb;
  item_id uuid;
  place int := 0;
begin
  if jsonb_typeof(workout -> 'exercises') is distinct from 'array' or jsonb_array_length(workout -> 'exercises') not between 1 and 20 then
    raise exception 'A workout needs 1 to 20 exercises' using errcode = '22023';
  end if;
  insert into public.workouts (id, started_at, duration_ms, kcal)
  values (new_id, (workout ->> 'started_at')::timestamptz, (workout ->> 'duration_ms')::int, (workout ->> 'kcal')::numeric)
  on conflict (id) do nothing;
  if not found then return; end if;

  for item in select * from jsonb_array_elements(workout -> 'exercises') loop
    place := place + 1;
    insert into public.workout_exercises (workout_id, position, exercise_id, camera_angle, load_kg, hold_ms, form_score, rep_source, rep_log)
    values (new_id, place, item ->> 'exercise_id', item ->> 'camera_angle', (item ->> 'load_kg')::numeric, (item ->> 'hold_ms')::int,
      (item ->> 'form_score')::numeric, coalesce(item ->> 'rep_source', 'auto'), coalesce(item -> 'rep_log', '[]'))
    returning id into item_id;
    insert into public.workout_sets (workout_exercise_id, set_number, reps)
    select item_id, s.ordinality, (s.value ->> 'reps')::int
    from jsonb_array_elements(coalesce(item -> 'sets', '[]')) with ordinality s;
  end loop;
end $$;

-- Deletes the account and, through cascades, everything belonging to it, contributed samples included.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on all functions in schema private from public, anon;
grant execute on function private.is_admin() to authenticated;
revoke execute on function public.am_i_admin(), public.save_workout(jsonb), public.delete_my_account() from public, anon;
grant execute on function public.am_i_admin(), public.save_workout(jsonb), public.delete_my_account() to authenticated;
