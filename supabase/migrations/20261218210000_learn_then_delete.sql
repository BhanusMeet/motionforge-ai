-- Learn, then delete: recordings don't have to stay once a model has learned from them.

-- Each person's own model. Averages and spreads of their reps, no recordings. Private, also from admins.
create table public.personal_models (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  exercise_id text not null check (exercise_id ~ '^[a-z][a-z0-9-]{1,39}$'),
  camera_angle text not null check (camera_angle in ('side', 'front')),
  model jsonb not null check (jsonb_typeof(model) = 'object' and length(model::text) < 60000),
  updated_at timestamptz not null default now(),
  primary key (user_id, exercise_id, camera_angle)
);
create trigger personal_models_touch before update on public.personal_models for each row execute function private.touch();
alter table public.personal_models enable row level security;
create policy "own models" on public.personal_models for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.personal_models from anon, authenticated;
grant select, insert, update, delete on public.personal_models to authenticated;

-- Shared samples: after training, about a hundred numbers replace the recording. They are enough to train
-- and test again, and to leave someone out who withdraws.
alter table public.movement_samples alter column frames drop not null,
  add column features jsonb check (jsonb_typeof(features) = 'object' and length(features::text) < 8000),
  add constraint recording_or_features check (frames is not null or features is not null);

create or replace view public.training_samples with (security_invoker = true) as
select s.id, s.participant_id, s.exercise_id, s.camera_angle, s.aspect, s.format_version, s.frames, s.mean_visibility,
  d.name as dataset, d.status as dataset_status, l.verdict, l.errors,
  case when b.bucket < 70 then 'train' when b.bucket < 85 then 'validation' else 'test' end as split,
  s.app_verdict, s.features
from public.movement_samples s
join public.dataset_versions d on d.id = s.dataset_version_id
join lateral (select verdict, errors from public.movement_labels where sample_id = s.id order by created_at desc limit 1) l on true
cross join lateral (select ('x' || substr(md5(s.participant_id::text), 1, 6))::bit(24)::int % 100 as bucket) b
where s.label_status = 'approved' and l.verdict in ('correct', 'incorrect') and private.consent_is_active(s.consent_id);

-- `features`: { sample id: { version, numbers } }. Only approved samples lose their recording. Returns how many.
create function public.delete_trained_recordings(features jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare removed integer;
begin
  if not private.is_admin() then raise exception 'Administrators only' using errcode = '42501'; end if;
  update public.movement_samples s set features = f.value, frames = null
  from jsonb_each(delete_trained_recordings.features) f
  where s.id = f.key::uuid and s.label_status = 'approved' and s.frames is not null and jsonb_array_length(f.value -> 'numbers') > 10;
  get diagnostics removed = row_count;
  return removed;
end $$;
revoke execute on function public.delete_trained_recordings(jsonb) from public, anon;
grant execute on function public.delete_trained_recordings(jsonb) to authenticated;
