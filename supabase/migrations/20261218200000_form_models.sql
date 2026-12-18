-- Form models: trained in an admin's browser from approved samples, one per exercise and camera angle.
-- A model only reaches workouts after it passed the limits below and an admin switched it on.

alter table public.model_versions
  add column camera_angle text not null check (camera_angle in ('side', 'front')),
  add column weights jsonb not null check (jsonb_typeof(weights) = 'object' and length(weights::text) < 300000);
drop index public.one_deployed_model;
create unique index one_deployed_model on public.model_versions (exercise_id, camera_angle) where status = 'deployed';
alter table public.model_versions drop constraint model_versions_exercise_id_version_key;
alter table public.model_versions add constraint model_versions_name unique (exercise_id, camera_angle, version);

-- Everyone who is signed in needs the model that is in use. It holds numbers only, nothing about people.
create policy "models: in use" on public.model_versions for select to authenticated using (status = 'deployed');

-- The fixed rules' own verdict, so a model can be compared with them.
create or replace view public.training_samples with (security_invoker = true) as
select s.id, s.participant_id, s.exercise_id, s.camera_angle, s.aspect, s.format_version, s.frames, s.mean_visibility,
  d.name as dataset, d.status as dataset_status, l.verdict, l.errors,
  case when b.bucket < 70 then 'train' when b.bucket < 85 then 'validation' else 'test' end as split,
  s.app_verdict
from public.movement_samples s
join public.dataset_versions d on d.id = s.dataset_version_id
join lateral (select verdict, errors from public.movement_labels where sample_id = s.id order by created_at desc limit 1) l on true
cross join lateral (select ('x' || substr(md5(s.participant_id::text), 1, 6))::bit(24)::int % 100 as bucket) b
where s.label_status = 'approved' and l.verdict in ('correct', 'incorrect') and private.consent_is_active(s.consent_id);

-- Keeps the newest training result. Earlier results that were never used are replaced.
create function public.save_model(exercise text, angle text, weights jsonb, metrics jsonb) returns public.model_versions
language plpgsql security definer set search_path = '' as $$
declare
  result public.model_versions;
  people integer; correct integer; incorrect integer;
  passed boolean;
begin
  if not private.is_admin() then raise exception 'Administrators only' using errcode = '42501'; end if;
  -- Counted here, not taken from the browser. MIN_TO_USE in src/training/formModel.js shows the same limits.
  select count(distinct t.participant_id), count(*) filter (where t.verdict = 'correct'), count(*) filter (where t.verdict = 'incorrect')
    into people, correct, incorrect
  from public.training_samples t where t.exercise_id = exercise and t.camera_angle = angle;
  passed = coalesce(people >= 10 and correct >= 50 and incorrect >= 50
    and (metrics ->> 'accuracy')::numeric >= 0.8
    and (metrics ->> 'accuracy')::numeric >= (metrics ->> 'rules')::numeric + 0.02, false);

  delete from public.model_versions m where m.exercise_id = exercise and m.camera_angle = angle and m.status in ('candidate', 'validated');
  insert into public.model_versions (exercise_id, camera_angle, version, dataset_version_id, compared_with, metrics, weights, status, validated_at)
  values (
    exercise, angle, to_char(clock_timestamp() at time zone 'utc', 'YYYYMMDD-HH24MISS-MS'),
    (select id from public.dataset_versions where status = 'open'),
    (select id from public.model_versions m where m.exercise_id = exercise and m.camera_angle = angle and m.status = 'deployed'),
    metrics, weights, case when passed then 'validated' else 'candidate' end, case when passed then now() end)
  returning * into result;
  return result;
end $$;

create function public.use_model(model uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare target public.model_versions;
begin
  if not private.is_admin() then raise exception 'Administrators only' using errcode = '42501'; end if;
  select * into target from public.model_versions where id = model for update;
  if not found or target.status <> 'validated' then
    raise exception 'Only a model that passed its test can be used' using errcode = '22023';
  end if;
  update public.model_versions set status = 'retired'
  where exercise_id = target.exercise_id and camera_angle = target.camera_angle and status = 'deployed';
  update public.model_versions set status = 'deployed' where id = model;
end $$;

-- Back to the fixed rules only.
create function public.stop_model(model uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Administrators only' using errcode = '42501'; end if;
  update public.model_versions set status = 'retired' where id = model and status = 'deployed';
end $$;

revoke execute on function public.save_model(text, text, jsonb, jsonb), public.use_model(uuid), public.stop_model(uuid) from public, anon;
grant execute on function public.save_model(text, text, jsonb, jsonb), public.use_model(uuid), public.stop_model(uuid) to authenticated;
