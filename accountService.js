import {supabase,supabaseConfigured} from './supabaseClient.js';

function requireClient() {
  if (!supabaseConfigured || !supabase) throw new Error('Account services are not connected yet. Configure the Saturday Madness Supabase project first.');
}
export async function signUpWithDisplayName({email,password,displayName}) {
  requireClient();
  const clean=String(displayName??'').trim();
  if (clean.length<3 || clean.length>24) throw new Error('Display name must be 3–24 characters.');
  const {data,error}=await supabase.auth.signUp({
    email:String(email).trim().toLowerCase(), password,
    options:{data:{display_name:clean}}
  });
  if(error) throw error;
  return data;
}
export async function signIn({email,password}) {
  requireClient();
  const {data,error}=await supabase.auth.signInWithPassword({email:String(email).trim().toLowerCase(),password});
  if(error) throw error;
  return data;
}
export async function signOut() {
  requireClient();
  const {error}=await supabase.auth.signOut();
  if(error) throw error;
}
export async function getMyProfile() {
  requireClient();
  const {data:{user},error:userError}=await supabase.auth.getUser();
  if(userError) throw userError;
  if(!user) return null;
  const {data,error}=await supabase.from('profiles').select('id,display_name,role,created_at').eq('id',user.id).maybeSingle();
  if(error) throw error;
  return data;
}
export async function updateMyDisplayName(displayName) {
  requireClient();
  const clean=String(displayName??'').trim();
  if(clean.length<3 || clean.length>24) throw new Error('Display name must be 3–24 characters.');
  const {data:{user},error:userError}=await supabase.auth.getUser();
  if(userError) throw userError;
  if(!user) throw new Error('Sign in first.');
  const {data,error}=await supabase.from('profiles').update({display_name:clean}).eq('id',user.id).select('id,display_name,role').single();
  if(error) throw error;
  return data;
}
export async function getLeaderboard(tournamentId) {
  requireClient();
  const {data,error}=await supabase.from('leaderboard_entries').select('*').eq('tournament_id',tournamentId).order('rank',{ascending:true});
  if(error) throw error;
  return data??[];
}
export async function getPublicBracket(userId,tournamentId) {
  requireClient();
  const {data,error}=await supabase.from('prediction_brackets').select('id,user_id,tournament_id,predicted_team1_score,predicted_team2_score,predicted_winner_score,submitted_at,profiles(display_name),prediction_picks(game_id,predicted_winner_team_id)').eq('user_id',userId).eq('tournament_id',tournamentId).single();
  if(error) throw error;
  return data;
}

export async function getPublishedTournaments() {
  requireClient();
  const {data,error}=await supabase.from('tournaments')
    .select('id,season,name,status,prediction_lock_at,published_at')
    .neq('status','setup').order('season',{ascending:false});
  if(error) throw error;
  return data??[];
}

export async function getMyPredictionBracket(tournamentId) {
  requireClient();
  const {data:{user},error:userError}=await supabase.auth.getUser();
  if(userError) throw userError;
  if(!user) throw new Error('Sign in first.');
  const {data,error}=await supabase.from('prediction_brackets')
    .select('id,tournament_id,predicted_team1_score,predicted_team2_score,predicted_winner_score,submitted_at,updated_at,prediction_picks(game_id,predicted_winner_team_id)')
    .eq('user_id',user.id).eq('tournament_id',tournamentId).maybeSingle();
  if(error) throw error;
  return data;
}

export async function savePredictionBracket({tournamentId,picks,predictedTeam1Score,predictedTeam2Score,submit=false}) {
  requireClient();
  const normalized=(picks??[]).map(p=>({
    game_id:String(p.gameId),
    predicted_winner_team_id:p.winnerTeamId
  }));
  const {data,error}=await supabase.rpc('save_prediction_bracket',{
    p_tournament_id:tournamentId,
    p_picks:normalized,
    p_predicted_team1_score:predictedTeam1Score===''||predictedTeam1Score==null?null:Number(predictedTeam1Score),
    p_predicted_team2_score:predictedTeam2Score===''||predictedTeam2Score==null?null:Number(predictedTeam2Score),
    p_submitted: Boolean(submit)
  });
  if(error) throw error;
  return data;
}

export async function getTournamentTeams(tournamentId) {
  requireClient();
  const {data,error}=await supabase.from('tournament_teams')
    .select('team_id,seed,region,qualification_type,committee_rank,teams(id,name,short_name,conference,logo_url,primary_color,secondary_color,is_independent)')
    .eq('tournament_id',tournamentId).order('region').order('seed');
  if(error) throw error;
  return data??[];
}

export async function getTournamentGames(tournamentId) {
  requireClient();
  const {data,error}=await supabase.from('games')
    .select('id,round,region,slot,team1_id,team2_id,score1,score2,winner_team_id,status,feeder_game_1,feeder_game_2,venue,kickoff_at,neutral_site')
    .eq('tournament_id',tournamentId).order('round').order('region').order('slot');
  if(error) throw error;
  return data??[];
}


export async function getTournamentHistory() {
  requireClient();
  const {data,error}=await supabase.from('tournaments')
    .select('id,season,name,status,published_at,champion_team_id,champion:teams!tournaments_champion_team_id_fkey(name),games(id,round,region,team1_id,team2_id,score1,score2,winner_team_id,status,teams1:teams!games_team1_id_fkey(name),teams2:teams!games_team2_id_fkey(name))')
    .neq('status','setup').order('season',{ascending:false});
  if(error) throw error;
  return (data??[]).map(t=>{
    const final=(t.games??[]).find(g=>g.id==='NCG');
    const runnerUp=final?.winner_team_id===final?.team1_id?final?.teams2?.name:final?.winner_team_id===final?.team2_id?final?.teams1?.name:null;
    const completed=(t.games??[]).filter(g=>g.status==='completed').length;
    return {id:t.id,season:t.season,name:t.name,status:t.status,champion:t.champion?.name??null,runnerUp,completed,total:31,final:final??null};
  });
}


export async function getMySettings() {
  requireClient();
  const {data:{user},error:userError}=await supabase.auth.getUser();
  if(userError) throw userError;
  if(!user) throw new Error('Sign in first.');
  const {data,error}=await supabase.from('user_settings').select('theme,notification_preferences').eq('user_id',user.id).maybeSingle();
  if(error) throw error;
  return data ?? {theme:'dark',notification_preferences:{games:true,results:true,predictions:true,leaderboard:true,announcements:true}};
}

export async function saveMySettings(settings) {
  requireClient();
  const {data:{user},error:userError}=await supabase.auth.getUser();
  if(userError) throw userError;
  if(!user) throw new Error('Sign in first.');
  const payload={user_id:user.id,theme:settings.theme==='light'?'light':'dark',notification_preferences:settings.notification_preferences??{}};
  const {data,error}=await supabase.from('user_settings').upsert(payload,{onConflict:'user_id'}).select('theme,notification_preferences').single();
  if(error) throw error;
  return data;
}

export async function getMyNotifications(limit=30) {
  requireClient();
  const {data,error}=await supabase.from('notifications').select('id,category,title,body,read_at,created_at').order('created_at',{ascending:false}).limit(limit);
  if(error) throw error;
  return data??[];
}

export async function markNotificationRead(id) {
  requireClient();
  const {error}=await supabase.from('notifications').update({read_at:new Date().toISOString()}).eq('id',id);
  if(error) throw error;
}

export async function markAllNotificationsRead() {
  requireClient();
  const {data:{user},error:userError}=await supabase.auth.getUser();
  if(userError) throw userError;
  if(!user) throw new Error('Sign in first.');
  const {error}=await supabase.from('notifications').update({read_at:new Date().toISOString()}).eq('user_id',user.id).is('read_at',null);
  if(error) throw error;
}
