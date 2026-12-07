import {supabase,supabaseConfigured} from './supabaseClient.js';
function client(){if(!supabaseConfigured||!supabase)throw new Error('Connect the Saturday Madness Supabase project first.');return supabase;}
export async function getAdminProfile(){const db=client();const {data:{user},error:userError}=await db.auth.getUser();if(userError)throw userError;if(!user)return null;const {data,error}=await db.from('profiles').select('id,display_name,role').eq('id',user.id).maybeSingle();if(error)throw error;return data;}
export async function adminListTournaments(){const {data,error}=await client().from('tournaments').select('id,season,name,status,prediction_lock_at,published_at').order('season',{ascending:false});if(error)throw error;return data??[];}
export async function adminListTeams(){const {data,error}=await client().from('teams').select('id,name,short_name,conference,is_independent,active').order('name');if(error)throw error;return data??[];}
export async function adminCreateTournament({season,name}){const {data,error}=await client().rpc('admin_create_tournament',{p_season:Number(season),p_name:name.trim()});if(error)throw error;return data;}
export async function adminUpsertTeam(team){const {data,error}=await client().rpc('admin_upsert_team',{p_team:team});if(error)throw error;return data;}
export async function adminSaveField(tournamentId,field){const {data,error}=await client().rpc('admin_save_tournament_field',{p_tournament_id:tournamentId,p_field:field});if(error)throw error;return data;}
export async function adminPublishTournament(tournamentId){const {data,error}=await client().rpc('admin_publish_tournament',{p_tournament_id:tournamentId});if(error)throw error;return data;}
export async function adminRecordResult(tournamentId,gameId,score1,score2){const {data,error}=await client().rpc('admin_record_game_result',{p_tournament_id:tournamentId,p_game_id:gameId,p_score1:Number(score1),p_score2:Number(score2)});if(error)throw error;return data;}
export async function adminSetTournamentStatus(tournamentId,status){const {data,error}=await client().rpc('admin_set_tournament_status',{p_tournament_id:tournamentId,p_status:status});if(error)throw error;return data;}

export async function adminListGames(tournamentId){const {data,error}=await client().from('games').select('id,round,region,slot,team1_id,team2_id,score1,score2,winner_team_id,status,feeder_game_1,feeder_game_2,venue,kickoff_at,neutral_site,teams1:teams!games_team1_id_fkey(name),teams2:teams!games_team2_id_fkey(name)').eq('tournament_id',tournamentId).order('round').order('region').order('slot');if(error)throw error;return data??[];}

export async function adminGetField(tournamentId){const {data,error}=await client().from('tournament_teams').select('team_id,seed,region,qualification_type,committee_rank').eq('tournament_id',tournamentId);if(error)throw error;return data??[];}

export async function adminSetPredictionLock(tournamentId,lockAt){const {data,error}=await client().rpc('admin_set_prediction_lock',{p_tournament_id:tournamentId,p_lock_at:lockAt||null});if(error)throw error;return data;}

export async function adminScheduleGame(tournamentId,gameId,{venue,kickoffAt,neutralSite}){const {data,error}=await client().rpc('admin_schedule_game',{p_tournament_id:tournamentId,p_game_id:gameId,p_venue:venue||null,p_kickoff_at:kickoffAt||null,p_neutral_site:Boolean(neutralSite)});if(error)throw error;return data;}
