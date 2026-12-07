import React, {useEffect, useMemo, useState} from 'react';
import {choosePrediction, predictionCompletion, resolvePredictedBracket} from './predictionWorkspace.js';
import {getMyPredictionBracket, getPublishedTournaments, getTournamentGames, getTournamentTeams, savePredictionBracket} from './accountService.js';
import {supabaseConfigured} from './supabaseClient.js';

const roundLabels=['Round of 32','Sweet 16','Elite Eight','Final Four','Championship'];
function makeWorkspace(teamRows,gameRows){
  const teams=new Map(teamRows.map(row=>[row.team_id,{id:row.team_id,name:row.teams?.name??'Team',seed:row.seed,region:row.region,logoUrl:row.teams?.logo_url}]));
  return gameRows.map(g=>({
    id:g.id,round:g.round,roundName:roundLabels[g.round],region:g.region,slot:g.slot,
    team1:g.team1_id?teams.get(g.team1_id)??null:null,
    team2:g.team2_id?teams.get(g.team2_id)??null:null,
    feederGameIds:[g.feeder_game_1,g.feeder_game_2].filter(Boolean)
  }));
}

export default function PredictionPanel(){
  const [tournaments,setTournaments]=useState([]);
  const [tournamentId,setTournamentId]=useState('');
  const [tournamentStatus,setTournamentStatus]=useState('');
  const [officialGames,setOfficialGames]=useState([]);
  const [picks,setPicks]=useState({});
  const [round,setRound]=useState(0);
  const [region,setRegion]=useState('North');
  const [score1,setScore1]=useState('');
  const [score2,setScore2]=useState('');
  const [loading,setLoading]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');

  useEffect(()=>{
    if(!supabaseConfigured)return;
    let active=true;
    getPublishedTournaments().then(rows=>{
      if(!active)return;
      const available=rows.filter(t=>t.status==='selection_published');
      setTournaments(available);
      if(available.length)setTournamentId(available[0].id);
    }).catch(e=>{if(active)setError(e.message??'Unable to load tournaments.');});
    return ()=>{active=false;};
  },[]);

  useEffect(()=>{
    if(!tournamentId)return;
    let active=true;setLoading(true);setError('');setMessage('');
    Promise.all([getTournamentTeams(tournamentId),getTournamentGames(tournamentId),getMyPredictionBracket(tournamentId)])
      .then(([teamRows,gameRows,bracket])=>{
        if(!active)return;
        const workspace=makeWorkspace(teamRows,gameRows);
        setOfficialGames(workspace);
        const saved={};
        for(const pick of bracket?.prediction_picks??[])saved[pick.game_id]=pick.predicted_winner_team_id;
        setPicks(saved);
        setScore1(bracket?.predicted_team1_score==null?'':String(bracket.predicted_team1_score));
        setScore2(bracket?.predicted_team2_score==null?'':String(bracket.predicted_team2_score));
      }).catch(e=>{if(active){setOfficialGames([]);setError(e.message??'Unable to load your bracket. Sign in to make predictions.');}})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[tournamentId]);

  const resolved=useMemo(()=>resolvePredictedBracket(officialGames,picks),[officialGames,picks]);
  const completion=useMemo(()=>predictionCompletion(officialGames,picks),[officialGames,picks]);
  const visible=resolved.filter(g=>g.round===round&&(round>=3||g.region===region));
  function pick(gameId,teamId){
    try{setPicks(current=>choosePrediction(officialGames,current,gameId,teamId));setMessage('');setError('');}
    catch(e){setError(e.message);}
  }
  async function save(submit){
    setBusy(true);setError('');setMessage('');
    try{
      await savePredictionBracket({tournamentId,picks:Object.entries(picks).map(([gameId,winnerTeamId])=>({gameId,winnerTeamId})),predictedTeam1Score:score1,predictedTeam2Score:score2,submit});
      setMessage(submit?'Your prediction bracket is submitted.':'Your prediction draft is saved.');
    }catch(e){setError(e.message??'Unable to save your bracket.');}
    finally{setBusy(false);}
  }

  return <section className="prediction-panel">
    <div className="prediction-heading"><div><p className="eyebrow gold">MAKE YOUR PICKS</p><h2>Build your prediction bracket</h2></div><span className="muted">31 games · 800 possible points</span></div>
    {!supabaseConfigured?<p className="account-note">Prediction brackets will unlock once the Saturday Madness database is connected.</p>:tournaments.length===0?<p className="account-note">No published tournament is currently accepting predictions. The bracket opens after Selection Sunday.</p>:<>
      <div className="prediction-controls"><select aria-label="Choose tournament" value={tournamentId} onChange={e=>setTournamentId(e.target.value)}>{tournaments.map(t=><option key={t.id} value={t.id}>{t.name||`${t.season} Tournament`}</option>)}</select><div className="pick-progress"><strong>{completion.chosen}/31</strong><span>picks made</span><div className="pick-track"><i style={{width:`${completion.percent}%`}}/></div></div></div>
      {loading?<p className="account-note">Loading your prediction bracket…</p>:officialGames.length===0?<p className="account-note">Sign in to load or create your prediction bracket. Use the Account panel above.</p>:<>
        <nav className="prediction-rounds">{roundLabels.map((name,i)=><button key={name} className={round===i?'selected':''} onClick={()=>setRound(i)}>{['R32','S16','E8','F4','Title'][i]}</button>)}</nav>
        {round<3&&<div className="regions prediction-regions">{['North','South','East','West'].map(r=><button key={r} className={region===r?'chosen':''} onClick={()=>setRegion(r)}>{r}</button>)}</div>}
        <div className="prediction-games">{visible.map(g=><article className="prediction-game" key={g.id}><div className="game-meta"><span>{g.region}</span><span>{g.predictedWinner?'PICKED':'CHOOSE WINNER'}</span></div>{[g.team1,g.team2].map((team,i)=>{
          const chosen=team&&g.predictedWinner?.id===team.id;
          return <button type="button" disabled={!team} onClick={()=>team&&pick(g.id,team.id)} className={`prediction-team ${chosen?'picked':''}`} key={i}><span className="seed">{team?.seed??'—'}</span><span>{team?.name??'Winner of previous game'}</span><strong>{chosen?'✓':team?'Pick':'—'}</strong></button>;
        })}</article>)}</div>
        <div className="championship-prediction"><div><p className="eyebrow gold">CHAMPIONSHIP TIEBREAKER</p><h3>Predict the title-game score</h3><p>Used to break ties when participants finish with the same points.</p></div><div className="title-score-inputs"><label>Team 1<input type="number" min="0" value={score1} onChange={e=>setScore1(e.target.value)} placeholder="Score"/></label><label>Team 2<input type="number" min="0" value={score2} onChange={e=>setScore2(e.target.value)} placeholder="Score"/></label></div></div>
        <div className="prediction-save"><span>{completion.complete?'All 31 picks are complete.':'Finish your picks before submitting.'}</span><div><button className="quiet-save" disabled={busy} onClick={()=>save(false)}>Save draft</button><button className="primary" disabled={busy||!completion.complete||score1===''||score2===''||Number(score1)===Number(score2)} onClick={()=>save(true)}>{busy?'Saving…':'Submit bracket'}</button></div></div>
      </>}
    </>}
    {message&&<p className="success-message">{message}</p>}{error&&<p className="error">{error}</p>}
  </section>;
}
