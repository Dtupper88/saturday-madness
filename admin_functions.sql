-- Secure administrator operations. Run after schema.sql and leaderboard.sql in the NEW project.
-- Every write verifies the authenticated profile role inside the database.
create or replace function public.require_admin()
returns void language plpgsql security definer set search_path=public
as $$ begin if not public.is_admin() then raise exception 'Administrator access required.'; end if; end; $$;

create or replace function public.admin_create_tournament(p_season integer,p_name text)
returns uuid language plpgsql security definer set search_path=public
as $$ declare v_id uuid; begin
 perform public.require_admin();
 if p_season < 2020 or p_season > 2100 or length(trim(p_name)) not between 3 and 80 then raise exception 'Enter a valid season and tournament name.'; end if;
 insert into public.tournaments(season,name) values(p_season,trim(p_name)) returning id into v_id;
 insert into public.admin_audit_log(admin_user_id,action,target_type,target_id,details) values(auth.uid(),'create_tournament','tournament',v_id::text,jsonb_build_object('season',p_season,'name',trim(p_name)));
 return v_id;
end $$;

create or replace function public.admin_upsert_team(p_team jsonb)
returns uuid language plpgsql security definer set search_path=public
as $$ declare v_id uuid; v_name text; begin
 perform public.require_admin(); v_name:=trim(coalesce(p_team->>'name',''));
 if length(v_name) not between 2 and 80 then raise exception 'Team name must be 2–80 characters.'; end if;
 if nullif(p_team->>'id','') is not null then
   update public.teams set name=v_name,short_name=nullif(trim(p_team->>'short_name'),''),conference=nullif(trim(p_team->>'conference'),''),is_independent=coalesce((p_team->>'is_independent')::boolean,false),active=true where id=(p_team->>'id')::uuid returning id into v_id;
 end if;
 if v_id is null then
   insert into public.teams(name,short_name,conference,is_independent) values(v_name,nullif(trim(p_team->>'short_name'),''),nullif(trim(p_team->>'conference'),''),coalesce((p_team->>'is_independent')::boolean,false)) returning id into v_id;
 end if;
 insert into public.admin_audit_log(admin_user_id,action,target_type,target_id,details) values(auth.uid(),'upsert_team','team',v_id::text,jsonb_build_object('name',v_name));
 return v_id;
end $$;

create or replace function public.admin_save_tournament_field(p_tournament_id uuid,p_field jsonb)
returns integer language plpgsql security definer set search_path=public
as $$ declare v_count integer; v_auto integer; v_atlarge integer; v_region text; begin
 perform public.require_admin();
 if jsonb_typeof(p_field)<>'array' then raise exception 'Field must be a list of teams.'; end if;
 perform 1 from public.tournaments where id=p_tournament_id and status='setup' for update;
 if not found then raise exception 'Only a tournament in setup can have its field edited.'; end if;
 select count(*) into v_count from jsonb_to_recordset(p_field) as x(team_id uuid,qualification_type text,committee_rank integer,region text,seed integer);
 select count(*) filter(where qualification_type='automatic'),count(*) filter(where qualification_type='at_large') into v_auto,v_atlarge from jsonb_to_recordset(p_field) as x(team_id uuid,qualification_type text,committee_rank integer,region text,seed integer);
 if v_count<>32 or v_auto<>10 or v_atlarge<>22 then raise exception 'The field must contain 32 teams: exactly 10 automatic bids and 22 at-large bids.'; end if;
 if exists(select 1 from jsonb_to_recordset(p_field) as x(team_id uuid,qualification_type text,committee_rank integer,region text,seed integer) where qualification_type not in ('automatic','at_large') or region not in ('North','South','East','West') or seed is null or seed not between 1 and 8) then raise exception 'Every selected team needs a valid bid type, region, and seed.'; end if;
 if (select count(distinct team_id) from jsonb_to_recordset(p_field) as x(team_id uuid,qualification_type text,committee_rank integer,region text,seed integer))<>32 then raise exception 'A team can only appear once in the field.'; end if;
 if exists(select 1 from jsonb_to_recordset(p_field) as x(team_id uuid,qualification_type text,committee_rank integer,region text,seed integer) group by region,seed having count(*)<>1) then raise exception 'Each region must have one team at every seed from 1 to 8.'; end if;
 foreach v_region in array array['North','South','East','West'] loop
  if (select count(*) from jsonb_to_recordset(p_field) as x(team_id uuid,qualification_type text,committee_rank integer,region text,seed integer) where region=v_region)<>8 then raise exception 'Each region must contain exactly eight teams.'; end if;
 end loop;
 if exists(select 1 from jsonb_to_recordset(p_field) as x(team_id uuid,qualification_type text,committee_rank integer,region text,seed integer) left join public.teams t on t.id=x.team_id where t.id is null or not t.active) then raise exception 'The field contains a missing or inactive team.'; end if;
 delete from public.tournament_teams where tournament_id=p_tournament_id;
 insert into public.tournament_teams(tournament_id,team_id,seed,region,qualification_type,committee_rank)
 select p_tournament_id,team_id,seed,region,qualification_type,committee_rank from jsonb_to_recordset(p_field) as x(team_id uuid,qualification_type text,committee_rank integer,region text,seed integer);
 insert into public.admin_audit_log(admin_user_id,action,target_type,target_id,details) values(auth.uid(),'save_field','tournament',p_tournament_id::text,jsonb_build_object('teams',v_count,'automatic',v_auto,'at_large',v_atlarge));
 return v_count;
end $$;

create or replace function public.admin_publish_tournament(p_tournament_id uuid)
returns integer language plpgsql security definer set search_path=public
as $$ declare v_count integer; v_region text; v_slot integer; v_seed1 integer; v_seed2 integer; v_game text; begin
 perform public.require_admin();
 perform 1 from public.tournaments where id=p_tournament_id and status='setup' for update;
 if not found then raise exception 'Tournament is not in setup.'; end if;
 select count(*) into v_count from public.tournament_teams where tournament_id=p_tournament_id;
 if v_count<>32 then raise exception 'Save a complete 32-team field before publishing.'; end if;
 if (select count(*) from public.tournament_teams where tournament_id=p_tournament_id and qualification_type='automatic')<>10 or (select count(*) from public.tournament_teams where tournament_id=p_tournament_id and qualification_type='at_large')<>22 then raise exception 'The field must contain 10 automatic bids and 22 at-large bids.'; end if;
 if exists(select 1 from public.tournament_teams where tournament_id=p_tournament_id group by region having count(*)<>8) then raise exception 'Each region must contain eight teams.'; end if;
 if exists(select 1 from public.tournament_teams where tournament_id=p_tournament_id group by region,seed having count(*)<>1) or exists(select 1 from public.tournament_teams where tournament_id=p_tournament_id group by region having count(distinct seed)<>8) then raise exception 'Each region needs unique seeds 1–8.'; end if;
 for v_region in select unnest(array['North','South','East','West']) loop
  for v_slot in 0..3 loop
   if v_slot=0 then v_seed1:=1;v_seed2:=8; elsif v_slot=1 then v_seed1:=4;v_seed2:=5; elsif v_slot=2 then v_seed1:=2;v_seed2:=7; else v_seed1:=3;v_seed2:=6; end if;
   v_game:='R32-'||(array_position(array['North','South','East','West'],v_region)-1)::text||'-'||v_slot;
   insert into public.games(id,tournament_id,round,region,slot,team1_id,team2_id)
   select v_game,p_tournament_id,0,v_region,v_slot,a.team_id,b.team_id from public.tournament_teams a join public.tournament_teams b on b.tournament_id=a.tournament_id and b.region=a.region and b.seed=v_seed2 where a.tournament_id=p_tournament_id and a.region=v_region and a.seed=v_seed1;
  end loop;
  for v_slot in 0..1 loop
   insert into public.games(id,tournament_id,round,region,slot,feeder_game_1,feeder_game_2) values('S16-'||(array_position(array['North','South','East','West'],v_region)-1)::text||'-'||v_slot,p_tournament_id,1,v_region,v_slot,'R32-'||(array_position(array['North','South','East','West'],v_region)-1)::text||'-'||(v_slot*2),'R32-'||(array_position(array['North','South','East','West'],v_region)-1)::text||'-'||(v_slot*2+1));
  end loop;
  insert into public.games(id,tournament_id,round,region,slot,feeder_game_1,feeder_game_2) values('E8-'||(array_position(array['North','South','East','West'],v_region)-1)::text,p_tournament_id,2,v_region,0,'S16-'||(array_position(array['North','South','East','West'],v_region)-1)::text||'-0','S16-'||(array_position(array['North','South','East','West'],v_region)-1)::text||'-1');
 end loop;
 insert into public.games(id,tournament_id,round,region,slot,feeder_game_1,feeder_game_2) values
 ('FF-0',p_tournament_id,3,'Final Four',0,'E8-0','E8-1'),('FF-1',p_tournament_id,3,'Final Four',1,'E8-2','E8-3'),('NCG',p_tournament_id,4,'Championship',0,'FF-0','FF-1');
 update public.tournaments set status='selection_published',published_at=now() where id=p_tournament_id;
 insert into public.admin_audit_log(admin_user_id,action,target_type,target_id,details) values(auth.uid(),'publish_bracket','tournament',p_tournament_id::text,jsonb_build_object('games',31));
 return 31;
end $$;

create or replace function public.admin_record_game_result(p_tournament_id uuid,p_game_id text,p_score1 integer,p_score2 integer)
returns void language plpgsql security definer set search_path=public
as $$ declare v_game public.games%rowtype; v_winner uuid; v_round integer; v_changed integer; v_champion uuid; begin
 perform public.require_admin();
 if p_score1 is null or p_score2 is null or p_score1<0 or p_score2<0 or p_score1=p_score2 then raise exception 'Enter two different non-negative whole-number scores.'; end if;
 select * into v_game from public.games where tournament_id=p_tournament_id and id=p_game_id for update;
 if not found or v_game.team1_id is null or v_game.team2_id is null then raise exception 'That game is not ready to receive a final score.'; end if;
 v_winner:=case when p_score1>p_score2 then v_game.team1_id else v_game.team2_id end;
 update public.games set score1=p_score1,score2=p_score2,winner_team_id=v_winner,status='completed',updated_at=now() where tournament_id=p_tournament_id and id=p_game_id;
 for v_round in 1..4 loop
  update public.games g set
   team1_id=a.winner_team_id,team2_id=b.winner_team_id,
   score1=case when g.team1_id is distinct from a.winner_team_id or g.team2_id is distinct from b.winner_team_id then null else g.score1 end,
   score2=case when g.team1_id is distinct from a.winner_team_id or g.team2_id is distinct from b.winner_team_id then null else g.score2 end,
   winner_team_id=case when g.team1_id is distinct from a.winner_team_id or g.team2_id is distinct from b.winner_team_id then null else g.winner_team_id end,
   status=case when g.team1_id is distinct from a.winner_team_id or g.team2_id is distinct from b.winner_team_id then 'upcoming'::public.game_status else g.status end,
   updated_at=now()
  from public.games a,public.games b
  where g.tournament_id=p_tournament_id and g.round=v_round and a.tournament_id=g.tournament_id and b.tournament_id=g.tournament_id and a.id=g.feeder_game_1 and b.id=g.feeder_game_2;
 end loop;
 update public.tournaments set status='in_progress',champion_team_id=null where id=p_tournament_id;
 select winner_team_id into v_champion from public.games where tournament_id=p_tournament_id and id='NCG' and status='completed';
 if v_champion is not null then update public.tournaments set status='completed',champion_team_id=v_champion where id=p_tournament_id; end if;
 insert into public.admin_audit_log(admin_user_id,action,target_type,target_id,details) values(auth.uid(),'record_game_result','game',p_game_id,jsonb_build_object('tournament_id',p_tournament_id,'score1',p_score1,'score2',p_score2,'winner_team_id',v_winner));
end $$;

create or replace function public.admin_set_tournament_status(p_tournament_id uuid,p_status text)
returns void language plpgsql security definer set search_path=public
as $$ begin
 perform public.require_admin();
 if p_status not in ('selection_published','in_progress','completed') then raise exception 'Invalid tournament status.'; end if;
 update public.tournaments set status=p_status where id=p_tournament_id;
 if not found then raise exception 'Tournament not found.'; end if;
 insert into public.admin_audit_log(admin_user_id,action,target_type,target_id,details) values(auth.uid(),'set_tournament_status','tournament',p_tournament_id::text,jsonb_build_object('status',p_status));
end $$;

revoke all on function public.require_admin() from public;
revoke all on function public.admin_create_tournament(integer,text) from public;
revoke all on function public.admin_upsert_team(jsonb) from public;
revoke all on function public.admin_save_tournament_field(uuid,jsonb) from public;
revoke all on function public.admin_publish_tournament(uuid) from public;
revoke all on function public.admin_record_game_result(uuid,text,integer,integer) from public;
revoke all on function public.admin_set_tournament_status(uuid,text) from public;
grant execute on function public.admin_create_tournament(integer,text),public.admin_upsert_team(jsonb),public.admin_save_tournament_field(uuid,jsonb),public.admin_publish_tournament(uuid),public.admin_record_game_result(uuid,text,integer,integer),public.admin_set_tournament_status(uuid,text) to authenticated;

create or replace function public.admin_set_prediction_lock(p_tournament_id uuid,p_lock_at timestamptz)
returns void language plpgsql security definer set search_path=public
as $$ begin
 perform public.require_admin();
 update public.tournaments set prediction_lock_at=p_lock_at where id=p_tournament_id and status='selection_published';
 if not found then raise exception 'Prediction deadlines can only be changed after bracket publication and before tournament play.'; end if;
 insert into public.admin_audit_log(admin_user_id,action,target_type,target_id,details) values(auth.uid(),'set_prediction_lock','tournament',p_tournament_id::text,jsonb_build_object('prediction_lock_at',p_lock_at));
end $$;
revoke all on function public.admin_set_prediction_lock(uuid,timestamptz) from public;
grant execute on function public.admin_set_prediction_lock(uuid,timestamptz) to authenticated;


-- Admin scheduling: venue, kickoff and neutral-site designation for any published game.
create or replace function public.admin_schedule_game(
  p_tournament_id uuid,
  p_game_id text,
  p_venue text,
  p_kickoff_at timestamptz,
  p_neutral_site boolean default false
)
returns void language plpgsql security definer set search_path=public
as $$
begin
  perform public.require_admin();
  if p_venue is not null and length(trim(p_venue)) > 120 then
    raise exception 'Venue name must be 120 characters or fewer.';
  end if;
  update public.games
    set venue=nullif(trim(p_venue),''), kickoff_at=p_kickoff_at,
        neutral_site=coalesce(p_neutral_site,false), updated_at=now()
    where tournament_id=p_tournament_id and id=p_game_id;
  if not found then raise exception 'Game not found for this tournament.'; end if;
  insert into public.admin_audit_log(admin_user_id,action,target_type,target_id,details)
    values(auth.uid(),'schedule_game','game',p_game_id,jsonb_build_object(
      'tournament_id',p_tournament_id,'venue',nullif(trim(p_venue),''),
      'kickoff_at',p_kickoff_at,'neutral_site',coalesce(p_neutral_site,false)));
end $$;
revoke all on function public.admin_schedule_game(uuid,text,text,timestamptz,boolean) from public;
grant execute on function public.admin_schedule_game(uuid,text,text,timestamptz,boolean) to authenticated;
