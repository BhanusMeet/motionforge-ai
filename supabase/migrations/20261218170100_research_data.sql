-- Voluntary movement data: consent, samples, reviews, datasets and models.
--
-- Samples carry a random participant id instead of an account. data_consent is the only link between the
-- two, and admins can't read it. Nothing here counts as ground truth until an admin has approved it.

create table public.data_consent (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  participant_id uuid not null,
  consent_version text not null, -- which wording the person agreed to
  granted_at timestamptz not null default now(),
  withdrawn_at timestamptz
);
create unique index one_active_consent on public.data_consent (user_id) where withdrawn_at is null;

create table public.dataset_versions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 1 and 60),
  status text not null default 'open' check (status in ('open', 'frozen')),
  created_at timestamptz not null default now(),
  frozen_at timestamptz,
  check ((status = 'frozen') = (frozen_at is not null))
);
create unique index one_open_dataset on public.dataset_versions ((true)) where status = 'open';
insert into public.dataset_versions (name) values ('v1');

create table public.movement_samples (
  id uuid primary key default gen_random_uuid(),
  consent_id uuid not null references public.data_consent on delete cascade,
  participant_id uuid not null, -- filled in by a trigger
  exercise_id text not null check (exercise_id ~ '^[a-z][a-z0-9-]{1,39}$'),
  camera_angle text not null check (camera_angle in ('side', 'front')),
  captured_at timestamptz not null,
  format_version smallint not null default 1,
  aspect numeric(6, 4) not null check (aspect between 0.2 and 5),
  -- [[milliseconds, [x, y, z, visibility], ...], ...]. Landmark order is in src/data/samples.js.
  frames jsonb not null check (jsonb_typeof(frames) = 'array' and jsonb_array_length(frames) between 5 and 250 and length(frames::text) < 400000),
  frames_hash text not null, -- filled in by a trigger; finds exact duplicates
  mean_visibility numeric(4, 3) not null check (mean_visibility between 0 and 1),
  app_verdict jsonb not null default '{}' check (length(app_verdict::text) < 4000), -- what the app concluded
  self_label text check (self_label in ('right', 'wrong')), -- the person's own correction; a hint, not a label
  label_status text not null default 'unreviewed' check (label_status in ('unreviewed', 'approved', 'rejected', 'uncertain')),
  dataset_version_id uuid references public.dataset_versions,
  created_at timestamptz not null default now(),
  unique (participant_id, frames_hash),
  check ((label_status = 'approved') = (dataset_version_id is not null))
);
create index samples_to_review on public.movement_samples (label_status, exercise_id, camera_angle, created_at);
create index samples_by_consent on public.movement_samples (consent_id);
create index samples_by_dataset on public.movement_samples (dataset_version_id);

create table public.movement_labels (
  id uuid primary key default gen_random_uuid(),
  sample_id uuid not null references public.movement_samples on delete cascade,
  reviewer_id uuid references auth.users on delete set null,
  verdict text not null check (verdict in ('correct', 'incorrect', 'uncertain')),
  errors text[] not null default '{}' check (cardinality(errors) <= 12),
  decision text not null check (decision in ('approved', 'rejected', 'uncertain')),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  check (cardinality(errors) = 0 or verdict = 'incorrect')
);
create index labels_by_sample on public.movement_labels (sample_id, created_at desc);
create index labels_by_reviewer on public.movement_labels (reviewer_id);

create table public.model_versions (
  id uuid primary key default gen_random_uuid(),
  exercise_id text not null,
  version text not null,
  dataset_version_id uuid not null references public.dataset_versions,
  compared_with uuid references public.model_versions,
  metrics jsonb not null default '{}', -- on participants the model never saw
  status text not null default 'candidate' check (status in ('candidate', 'validated', 'deployed', 'retired', 'failed')),
  validated_at timestamptz,
  artifact_path text,
  created_at timestamptz not null default now(),
  unique (exercise_id, version),
  check (status not in ('validated', 'deployed') or validated_at is not null)
);
create unique index one_deployed_model on public.model_versions (exercise_id) where status = 'deployed';
create index models_by_dataset on public.model_versions (dataset_version_id);
create index models_by_baseline on public.model_versions (compared_with);

-- Helpers -------------------------------------------------------------------------------------------

create function private.owns_consent(consent uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.data_consent where id = consent and user_id = (select auth.uid()))
$$;
create function private.consent_is_active(consent uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.data_consent where id = consent and withdrawn_at is null)
$$;

-- Fills in what the sender may not choose, and limits how much one person can add in a day.
create function private.prepare_sample() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select participant_id into new.participant_id from public.data_consent
  where id = new.consent_id and user_id = auth.uid() and withdrawn_at is null;
  if new.participant_id is null then
    raise exception 'No active consent to share movement data' using errcode = '42501';
  end if;
  if (select count(*) from public.movement_samples s where s.participant_id = new.participant_id and s.created_at > now() - interval '1 day') >= 500 then
    raise exception 'Daily sample limit reached' using errcode = '54000';
  end if;
  new.frames_hash = encode(sha256(convert_to(new.frames::text, 'UTF8')), 'hex');
  return new;
end $$;
create trigger prepare_sample before insert on public.movement_samples for each row execute function private.prepare_sample();

-- Access --------------------------------------------------------------------------------------------

alter table public.data_consent enable row level security;
alter table public.dataset_versions enable row level security;
alter table public.movement_samples enable row level security;
alter table public.movement_labels enable row level security;
alter table public.model_versions enable row level security;

create policy "own consent: read" on public.data_consent for select to authenticated using (user_id = (select auth.uid()));

-- Contributors see their own. Admins see samples only while the consent behind them is active.
create policy "samples: read" on public.movement_samples for select to authenticated
  using (private.owns_consent(consent_id) or ((select private.is_admin()) and private.consent_is_active(consent_id)));
create policy "samples: contribute" on public.movement_samples for insert to authenticated
  with check (private.owns_consent(consent_id) and private.consent_is_active(consent_id));

create policy "labels: admins read" on public.movement_labels for select to authenticated
  using ((select private.is_admin()) and exists (select 1 from public.movement_samples s where s.id = sample_id));
create policy "datasets: admins read" on public.dataset_versions for select to authenticated using ((select private.is_admin()));
create policy "models: admins read" on public.model_versions for select to authenticated using ((select private.is_admin()));

revoke all on public.data_consent, public.dataset_versions, public.movement_samples, public.movement_labels, public.model_versions from anon, authenticated;
grant select on public.data_consent, public.dataset_versions, public.movement_samples, public.movement_labels, public.model_versions to authenticated;
-- Only these columns: status, dataset and participant can't be set by the sender.
grant insert (consent_id, exercise_id, camera_angle, captured_at, format_version, aspect, frames, mean_visibility, app_verdict, self_label)
  on public.movement_samples to authenticated;

-- Actions -------------------------------------------------------------------------------------------

create function public.grant_data_consent(version text) returns public.data_consent
language plpgsql security definer set search_path = '' as $$
declare result public.data_consent;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if coalesce(btrim(version), '') = '' then raise exception 'Consent version missing' using errcode = '22023'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and age >= 18) then
    raise exception 'Only adults can contribute movement data' using errcode = '42501';
  end if;
  select * into result from public.data_consent where user_id = auth.uid() and withdrawn_at is null;
  if found then return result; end if;
  insert into public.data_consent (user_id, participant_id, consent_version)
  values (
    auth.uid(),
    -- The same participant while earlier samples exist, so one person never ends up in both training and test data.
    coalesce((select s.participant_id from public.movement_samples s join public.data_consent c on c.id = s.consent_id
      where c.user_id = auth.uid() limit 1), gen_random_uuid()),
    version)
  returning * into result;
  return result;
end $$;

-- Stops new contributions and hides existing samples from review and training.
create function public.withdraw_data_consent() returns void
language sql security definer set search_path = '' as $$
  update public.data_consent set withdrawn_at = now() where user_id = auth.uid() and withdrawn_at is null
$$;

-- Deletes every sample this person contributed, with its labels. Returns how many.
create function public.delete_contributed_data() returns integer
language plpgsql security definer set search_path = '' as $$
declare removed integer;
begin
  delete from public.movement_samples s using public.data_consent c where c.id = s.consent_id and c.user_id = auth.uid();
  get diagnostics removed = row_count;
  return removed;
end $$;

-- An admin's review. Approving needs a clear verdict and puts the sample in the open dataset.
create function public.review_sample(sample uuid, verdict text, errors text[], decision text, note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare target public.movement_samples;
begin
  if not private.is_admin() then raise exception 'Administrators only' using errcode = '42501'; end if;
  select * into target from public.movement_samples where id = sample for update;
  if not found or not private.consent_is_active(target.consent_id) then
    raise exception 'This sample is no longer available' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.dataset_versions where id = target.dataset_version_id and status = 'frozen') then
    raise exception 'This sample belongs to a frozen dataset' using errcode = '55000';
  end if;
  if decision = 'approved' and verdict = 'uncertain' then
    raise exception 'An uncertain sample cannot be approved' using errcode = '22023';
  end if;
  if decision = 'approved' and verdict = 'incorrect' and coalesce(cardinality(errors), 0) = 0 then
    raise exception 'Choose at least one form error' using errcode = '22023';
  end if;
  insert into public.movement_labels (sample_id, reviewer_id, verdict, errors, decision, note)
  values (sample, auth.uid(), verdict, coalesce(errors, '{}'), decision, nullif(btrim(note), ''));
  update public.movement_samples set label_status = decision,
    dataset_version_id = case when decision = 'approved' then (select id from public.dataset_versions where status = 'open') end
  where id = sample;
end $$;

-- Closes the open dataset so training on it can be repeated, and opens the next one.
create function public.freeze_dataset(next_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Administrators only' using errcode = '42501'; end if;
  if not exists (select 1 from public.movement_samples s join public.dataset_versions d on d.id = s.dataset_version_id where d.status = 'open') then
    raise exception 'The open dataset has no approved samples' using errcode = '22023';
  end if;
  update public.dataset_versions set status = 'frozen', frozen_at = now() where status = 'open';
  insert into public.dataset_versions (name) values (btrim(next_name));
end $$;

/**
 * The only source a training job may read: approved, clearly labelled, consent still active.
 * The split is decided by participant, so nobody's reps appear in both training and test data.
 */
create view public.training_samples with (security_invoker = true) as
select s.id, s.participant_id, s.exercise_id, s.camera_angle, s.aspect, s.format_version, s.frames, s.mean_visibility,
  d.name as dataset, d.status as dataset_status, l.verdict, l.errors,
  case when b.bucket < 70 then 'train' when b.bucket < 85 then 'validation' else 'test' end as split
from public.movement_samples s
join public.dataset_versions d on d.id = s.dataset_version_id
join lateral (select verdict, errors from public.movement_labels where sample_id = s.id order by created_at desc limit 1) l on true
cross join lateral (select ('x' || substr(md5(s.participant_id::text), 1, 6))::bit(24)::int % 100 as bucket) b
where s.label_status = 'approved' and l.verdict in ('correct', 'incorrect') and private.consent_is_active(s.consent_id);

revoke all on public.training_samples from anon, authenticated;
grant select on public.training_samples to authenticated;

revoke execute on all functions in schema private from public, anon;
grant execute on function private.owns_consent(uuid), private.consent_is_active(uuid) to authenticated, service_role;
grant usage on schema private to service_role;
revoke execute on function public.grant_data_consent(text), public.withdraw_data_consent(), public.delete_contributed_data(),
  public.review_sample(uuid, text, text[], text, text), public.freeze_dataset(text) from public, anon;
grant execute on function public.grant_data_consent(text), public.withdraw_data_consent(), public.delete_contributed_data(),
  public.review_sample(uuid, text, text[], text, text), public.freeze_dataset(text) to authenticated;
