-- Run after schema.sql in the dedicated Saturday Madness Supabase project.
-- Scores are derived from completed official games and saved participant picks.
create or replace view public.leaderboard_entries
with (security_invoker = true)
as
with pick_scores as (
  select
    b.id as bracket_id,
    b.tournament_id,
    b.user_id,
    p.display_name,
    coalesce(sum(case
      when g.status='completed' and g.winner_team_id is not null
       and pk.predicted_winner_team_id=g.winner_team_id
      then case g.round when 0 then 10 when 1 then 20 when 2 then 40 when 3 then 80 when 4 then 160 else 0 end
      else 0 end),0)::integer as points,
    count(*) filter (where g.status='completed' and g.winner_team_id is not null)::integer as graded_picks,
    count(*) filter (where g.status='completed' and g.winner_team_id is not null
      and pk.predicted_winner_team_id=g.winner_team_id)::integer as correct_picks,
    b.predicted_team1_score,
    b.predicted_team2_score,
    b.predicted_winner_score,
    max(case when g.id='NCG' and g.status='completed' then g.score1+g.score2 end) as actual_combined_score,
    max(case when g.id='NCG' and g.status='completed'
      then case when g.winner_team_id=g.team1_id then g.score1 else g.score2 end end) as actual_winner_score,
    max(case when g.id='NCG' and g.status='completed' then g.winner_team_id::text end)::uuid as actual_champion_id,
    max(case when g.id='NCG' then pk.predicted_winner_team_id::text end)::uuid as predicted_champion_id
  from public.prediction_brackets b
  join public.profiles p on p.id=b.user_id
  left join public.prediction_picks pk on pk.bracket_id=b.id
  left join public.games g on g.tournament_id=b.tournament_id and g.id=pk.game_id
  where b.submitted_at is not null
  group by b.id,b.tournament_id,b.user_id,p.display_name,
    b.predicted_team1_score,b.predicted_team2_score,b.predicted_winner_score
), scored as (
  select *,
    case when actual_combined_score is not null and predicted_team1_score is not null and predicted_team2_score is not null
      then abs((predicted_team1_score+predicted_team2_score)-actual_combined_score) end as combined_difference,
    case when actual_winner_score is not null and predicted_winner_score is not null
      then abs(predicted_winner_score-actual_winner_score) end as winner_score_difference,
    case when graded_picks>0 then round((correct_picks::numeric/graded_picks)*100,1) else 0 end as accuracy
  from pick_scores
)
select
  dense_rank() over (
    partition by tournament_id
    order by points desc,
      combined_difference asc nulls last,
      winner_score_difference asc nulls last
  )::integer as rank,
  scored.tournament_id, scored.bracket_id, scored.user_id, scored.display_name, scored.points, scored.graded_picks,
  scored.correct_picks, scored.accuracy, scored.predicted_champion_id, predicted_champ.name as predicted_champion_name,
  scored.actual_champion_id, actual_champ.name as actual_champion_name,
  scored.combined_difference, scored.winner_score_difference
from scored
left join public.teams predicted_champ on predicted_champ.id=scored.predicted_champion_id
left join public.teams actual_champ on actual_champ.id=scored.actual_champion_id
order by rank, scored.display_name;

grant select on public.leaderboard_entries to authenticated;
