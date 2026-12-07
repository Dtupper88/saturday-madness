-- Saturday Madness schema foundation. Run only in the NEW dedicated Supabase project.
create extension if not exists pgcrypto;

create type public.app_role as enum ('participant', 'admin');
create type public.tournament_status as enum ('setup', 'selection_published', 'in_progress', 'completed');
create type public.game_status as enum ('upcoming', 'in_progress', 'completed');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null unique check (char_length(display_name) between 3 and 24),
  role public.app_role not null default 'participant',
  created_at timestamptz not null default now()
);

create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  season integer not null unique,
  name text not null,
  status public.tournament_status not null default 'setup',
  prediction_lock_at timestamptz,
  published_at timestamptz,
  champion_team_id uuid,
  created_at timestamptz not null default now()
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  external_key text unique,
  name text not null,
  short_name text,
  conference text,
  logo_url text,
  primary_color text,
  secondary_color text,
  is_independent boolean not null default false,
  active boolean not null default true
);

create table public.tournament_teams (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  team_id uuid not null references public.teams(id),
  seed integer check (seed between 1 and 8),
  region text check (region in ('North','South','East','West')),
  qualification_type text check (qualification_type in ('automatic','at_large')),
  committee_rank integer,
  primary key (tournament_id, team_id)
);

create table public.games (
  id text not null,
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  round smallint not null check (round between 0 and 4),
  region text not null,
  slot smallint not null,
  team1_id uuid references public.teams(id),
  team2_id uuid references public.teams(id),
  score1 integer check (score1 >= 0),
  score2 integer check (score2 >= 0),
  winner_team_id uuid references public.teams(id),
  status public.game_status not null default 'upcoming',
  feeder_game_1 text,
  feeder_game_2 text,
  venue text,
  kickoff_at timestamptz,
  neutral_site boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (tournament_id, id),
  check ((status <> 'completed') or (team1_id is not null and team2_id is not null and winner_team_id is not null and score1 is not null and score2 is not null and score1 <> score2))
);

create table public.prediction_brackets (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  predicted_team1_score integer check (predicted_team1_score >= 0),
  predicted_team2_score integer check (predicted_team2_score >= 0),
  predicted_winner_score integer check (predicted_winner_score >= 0),
  submitted_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (tournament_id, user_id)
);

create table public.prediction_picks (
  bracket_id uuid not null references public.prediction_brackets(id) on delete cascade,
  game_id text not null,
  predicted_winner_team_id uuid references public.teams(id),
  primary key (bracket_id, game_id)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references public.profiles(id),
  action text not null,
  target_type text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') $$;

alter table public.profiles enable row level security;
alter table public.tournaments enable row level security;
alter table public.teams enable row level security;
alter table public.tournament_teams enable row level security;
alter table public.games enable row level security;
alter table public.prediction_brackets enable row level security;
alter table public.prediction_picks enable row level security;
alter table public.notifications enable row level security;
alter table public.admin_audit_log enable row level security;

create policy "profiles visible to signed-in users" on public.profiles for select to authenticated using (true);
create policy "users update own display name" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "users create own profile" on public.profiles for insert to authenticated with check (id = auth.uid());

create policy "published tournaments visible" on public.tournaments for select using (status <> 'setup' or public.is_admin());
create policy "teams visible" on public.teams for select using (true);
create policy "published tournament teams visible" on public.tournament_teams for select using (
  public.is_admin() or exists (select 1 from public.tournaments t where t.id=tournament_id and t.status <> 'setup')
);
create policy "published games visible" on public.games for select using (
  public.is_admin() or exists (select 1 from public.tournaments t where t.id=tournament_id and t.status <> 'setup')
);

create policy "users read own brackets before start, all after start" on public.prediction_brackets for select to authenticated using (
  user_id=auth.uid() or public.is_admin() or exists (
    select 1 from public.tournaments t where t.id=tournament_id and t.status in ('in_progress','completed')
  )
);
create policy "users create own bracket before lock" on public.prediction_brackets for insert to authenticated with check (
  user_id=auth.uid() and exists (select 1 from public.tournaments t where t.id=tournament_id and t.status='selection_published' and (t.prediction_lock_at is null or now()<t.prediction_lock_at))
);
create policy "users update own bracket before lock" on public.prediction_brackets for update to authenticated using (
  user_id=auth.uid() and exists (select 1 from public.tournaments t where t.id=tournament_id and t.status='selection_published' and (t.prediction_lock_at is null or now()<t.prediction_lock_at))
) with check (user_id=auth.uid());

create policy "picks visible with bracket" on public.prediction_picks for select to authenticated using (
  exists (select 1 from public.prediction_brackets b where b.id=bracket_id and (b.user_id=auth.uid() or public.is_admin() or exists (select 1 from public.tournaments t where t.id=b.tournament_id and t.status in ('in_progress','completed'))))
);
create policy "users manage own picks before lock" on public.prediction_picks for all to authenticated using (
  exists (select 1 from public.prediction_brackets b join public.tournaments t on t.id=b.tournament_id where b.id=bracket_id and b.user_id=auth.uid() and t.status='selection_published' and (t.prediction_lock_at is null or now()<t.prediction_lock_at))
) with check (
  exists (select 1 from public.prediction_brackets b join public.tournaments t on t.id=b.tournament_id where b.id=bracket_id and b.user_id=auth.uid() and t.status='selection_published' and (t.prediction_lock_at is null or now()<t.prediction_lock_at))
);

create policy "users read own notifications" on public.notifications for select to authenticated using (user_id=auth.uid());
create policy "users mark own notifications read" on public.notifications for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy "admins read audit log" on public.admin_audit_log for select to authenticated using (public.is_admin());

-- Tournament writes, score entry, audit log inserts, and admin role assignment are intentionally
-- admin-only and should be performed through a trusted server-side function, never a browser key.


-- Automatically create a participant profile after signup.
-- Admin assignment must remain a trusted manual operation, never user-controlled metadata.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  requested_name text;
begin
  requested_name := trim(coalesce(new.raw_user_meta_data->>'display_name',''));
  if char_length(requested_name) < 3 or char_length(requested_name) > 24 then
    requested_name := 'Player-' || substr(replace(new.id::text,'-',''),1,8);
  end if;
  insert into public.profiles(id,display_name,role)
  values(new.id,requested_name,'participant');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Prevent users from changing their own role through profile updates.
create or replace function public.protect_profile_role()
returns trigger language plpgsql set search_path = public
as $$
begin
  if new.role <> old.role and not public.is_admin() and current_user not in ('postgres','supabase_admin') then
    raise exception 'Only an administrator can change account roles.';
  end if;
  return new;
end;
$$;
drop trigger if exists protect_profile_role_trigger on public.profiles;
create trigger protect_profile_role_trigger
before update on public.profiles
for each row execute procedure public.protect_profile_role();

-- Atomic prediction save: replaces the participant's picks in one transaction.
-- The function checks ownership, publication/lock state, valid game IDs, and tournament teams.
create or replace function public.save_prediction_bracket(
  p_tournament_id uuid,
  p_picks jsonb,
  p_predicted_team1_score integer default null,
  p_predicted_team2_score integer default null,
  p_submitted boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_bracket_id uuid;
  v_pick_count integer;
  v_valid_count integer;
  v_game_count integer;
  v_game public.games%rowtype;
  v_pick_team uuid;
  v_left_team uuid;
  v_right_team uuid;
begin
  if v_user_id is null then
    raise exception 'Sign in to save a prediction bracket.';
  end if;
  if jsonb_typeof(coalesce(p_picks, '[]'::jsonb)) <> 'array' then
    raise exception 'Picks must be submitted as a list.';
  end if;
  if p_predicted_team1_score is not null and p_predicted_team1_score < 0
     or p_predicted_team2_score is not null and p_predicted_team2_score < 0 then
    raise exception 'Predicted scores cannot be negative.';
  end if;
  if p_submitted and (p_predicted_team1_score is null or p_predicted_team2_score is null
      or p_predicted_team1_score = p_predicted_team2_score) then
    raise exception 'Enter a championship score with a predicted winner.';
  end if;

  perform 1 from public.tournaments t
    where t.id = p_tournament_id
      and t.status = 'selection_published'
      and (t.prediction_lock_at is null or now() < t.prediction_lock_at)
    for update;
  if not found then
    raise exception 'Predictions are not open for this tournament.';
  end if;

  select count(*) into v_game_count from public.games where tournament_id = p_tournament_id;
  select count(*) into v_pick_count from jsonb_to_recordset(coalesce(p_picks, '[]'::jsonb)) as p(game_id text, predicted_winner_team_id uuid);
  if v_pick_count <> (select count(distinct p.game_id) from jsonb_to_recordset(coalesce(p_picks, '[]'::jsonb)) as p(game_id text, predicted_winner_team_id uuid)) then
    raise exception 'A game can only have one pick.';
  end if;
  select count(*) into v_valid_count
  from jsonb_to_recordset(coalesce(p_picks, '[]'::jsonb)) as p(game_id text, predicted_winner_team_id uuid)
  join public.games g on g.tournament_id = p_tournament_id and g.id = p.game_id
  join public.tournament_teams tt on tt.tournament_id = p_tournament_id and tt.team_id = p.predicted_winner_team_id;

  if v_valid_count <> v_pick_count then
    raise exception 'One or more picks reference an invalid game or team.';
  end if;
  if p_submitted and (v_pick_count <> v_game_count or v_game_count <> 31) then
    raise exception 'Complete all 31 picks before submitting your bracket.';
  end if;

  -- Validate each pick against the two teams predicted to reach that matchup.
  -- This prevents crafted API calls from selecting arbitrary tournament teams.
  for v_game in
    select * from public.games where tournament_id = p_tournament_id
    order by round, region, slot
  loop
    select p.predicted_winner_team_id into v_pick_team
    from jsonb_to_recordset(coalesce(p_picks, '[]'::jsonb)) as p(game_id text, predicted_winner_team_id uuid)
    where p.game_id = v_game.id;
    if not found then continue; end if;

    if v_game.round = 0 then
      v_left_team := v_game.team1_id;
      v_right_team := v_game.team2_id;
    else
      select p.predicted_winner_team_id into v_left_team
      from jsonb_to_recordset(coalesce(p_picks, '[]'::jsonb)) as p(game_id text, predicted_winner_team_id uuid)
      where p.game_id = v_game.feeder_game_1;
      if not found then raise exception 'Complete the earlier matchup before choosing this winner.'; end if;
      select p.predicted_winner_team_id into v_right_team
      from jsonb_to_recordset(coalesce(p_picks, '[]'::jsonb)) as p(game_id text, predicted_winner_team_id uuid)
      where p.game_id = v_game.feeder_game_2;
      if not found then raise exception 'Complete the earlier matchup before choosing this winner.'; end if;
    end if;

    if v_left_team is null or v_right_team is null or v_pick_team is null
       or v_pick_team not in (v_left_team, v_right_team) then
      raise exception 'A pick does not match the teams in its predicted matchup.';
    end if;
  end loop;

  insert into public.prediction_brackets(
    tournament_id, user_id, predicted_team1_score, predicted_team2_score,
    predicted_winner_score, submitted_at, updated_at
  ) values (
    p_tournament_id, v_user_id, p_predicted_team1_score, p_predicted_team2_score,
    case when p_predicted_team1_score > p_predicted_team2_score then p_predicted_team1_score
         when p_predicted_team2_score > p_predicted_team1_score then p_predicted_team2_score
         else null end,
    case when p_submitted then now() else null end, now()
  )
  on conflict (tournament_id, user_id) do update set
    predicted_team1_score = excluded.predicted_team1_score,
    predicted_team2_score = excluded.predicted_team2_score,
    predicted_winner_score = excluded.predicted_winner_score,
    submitted_at = case when p_submitted then now() else null end,
    updated_at = now()
  returning id into v_bracket_id;

  delete from public.prediction_picks where bracket_id = v_bracket_id;
  insert into public.prediction_picks(bracket_id, game_id, predicted_winner_team_id)
  select v_bracket_id, p.game_id, p.predicted_winner_team_id
  from jsonb_to_recordset(coalesce(p_picks, '[]'::jsonb)) as p(game_id text, predicted_winner_team_id uuid);

  return v_bracket_id;
end;
$$;

revoke all on function public.save_prediction_bracket(uuid, jsonb, integer, integer, boolean) from public;
grant execute on function public.save_prediction_bracket(uuid, jsonb, integer, integer, boolean) to authenticated;


-- Per-account appearance and notification preferences.
create table if not exists public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  theme text not null default 'dark' check (theme in ('dark','light')),
  notification_preferences jsonb not null default '{"games":true,"results":true,"predictions":true,"leaderboard":true,"announcements":true}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.user_settings enable row level security;
drop policy if exists "users read own settings" on public.user_settings;
create policy "users read own settings" on public.user_settings for select to authenticated using (user_id=auth.uid());
drop policy if exists "users insert own settings" on public.user_settings;
create policy "users insert own settings" on public.user_settings for insert to authenticated with check (user_id=auth.uid());
drop policy if exists "users update own settings" on public.user_settings;
create policy "users update own settings" on public.user_settings for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
