import React, {useEffect, useMemo, useState} from 'react';
import AuthPanel from './AuthPanel.jsx';
import LeaderboardPanel from './LeaderboardPanel.jsx';
import PredictionPanel from './PredictionPanel.jsx';
import AdminPanel from './AdminPanel.jsx';
import HistoryPanel from './HistoryPanel.jsx';
import SettingsPanel from './SettingsPanel.jsx';
import {buildTournament, resolveTournament, recordFinalScore, clearGameResult, getChampion, getProgress, REGIONS, ROUND_NAMES} from './bracketEngine.js';
import {getPublishedTournaments,getTournamentTeams,getTournamentGames} from './accountService.js';

const sample = [
  [['A1','North 1'],['A2','North 2'],['A3','North 3'],['A4','North 4'],['A5','North 5'],['A6','North 6'],['A7','North 7'],['A8','North 8']],
  [['B1','South 1'],['B2','South 2'],['B3','South 3'],['B4','South 4'],['B5','South 5'],['B6','South 6'],['B7','South 7'],['B8','South 8']],
  [['C1','East 1'],['C2','East 2'],['C3','East 3'],['C4','East 4'],['C5','East 5'],['C6','East 6'],['C7','East 7'],['C8','East 8']],
  [['D1','West 1'],['D2','West 2'],['D3','West 3'],['D4','West 4'],['D5','West 5'],['D6','West 6'],['D7','West 7'],['D8','West 8']]
].map(r=>r.map(([id,name],i)=>({id,name,seed:i+1})));

export default function App(){
  const [games,setGames]=useState(()=>buildTournament(sample));
  const [region,setRegion]=useState('North');
  const [round,setRound]=useState(0);
  const [selected,setSelected]=useState(null);
  const [s1,setS1]=useState(''); const [s2,setS2]=useState('');
  const [error,setError]=useState('');
  const [liveTournament,setLiveTournament]=useState(null);
  const [refreshing,setRefreshing]=useState(false);
  const [theme,setTheme]=useState('dark');
  useEffect(()=>{document.documentElement.dataset.theme=theme;},[theme]);
  async function loadOfficialTournament(){setRefreshing(true);try{const list=await getPublishedTournaments();if(!list.length){setLiveTournament(null);return;}const current=list[0];const [field,rows]=await Promise.all([getTournamentTeams(current.id),getTournamentGames(current.id)]);const teamMap=Object.fromEntries(field.map(x=>[x.team_id,{id:x.team_id,name:x.teams?.name||'Unknown team',seed:x.seed,conference:x.teams?.conference,logoUrl:x.teams?.logo_url,primaryColor:x.teams?.primary_color}]));const mapped=rows.map(g=>({id:g.id,round:g.round,roundName:ROUND_NAMES[g.round],region:g.region,slot:g.slot,team1:teamMap[g.team1_id]||null,team2:teamMap[g.team2_id]||null,feederGameIds:[g.feeder_game_1,g.feeder_game_2].filter(Boolean),score1:g.score1,score2:g.score2,winnerId:g.winner_team_id,status:g.status,venue:g.venue,kickoff:g.kickoff_at,neutral:g.neutral_site}));setGames(resolveTournament(mapped));setLiveTournament(current);setError('');}catch(e){setError(e.message||'Unable to load the published tournament.');}finally{setRefreshing(false);}}
  useEffect(()=>{loadOfficialTournament();},[]);
  const progress=useMemo(()=>getProgress(games),[games]);
  const champion=getChampion(games);
  const visible=games.filter(g=>round===3||round===4 ? g.round===round : g.round===round && (round===3||g.region===region));
  const game=games.find(g=>g.id===selected);
  function save(){
    try { const next=recordFinalScore(games,selected,Number(s1),Number(s2)); setGames(next); setSelected(null); setError(''); setS1(''); setS2(''); }
    catch(e){setError(e.message);}
  }
  function undo(id){ if(confirm('Clear this final score? Later-round results depending on it may also be cleared.')) setGames(clearGameResult(games,id)); }
  return <main className="shell">
    <header><img className="brand-logo" src="/saturday-madness-logo.png" alt="Saturday Madness logo"/><div className="brand-copy"><div className="eyebrow">COLLEGE FOOTBALL TOURNAMENT</div><h1>Saturday <span>Madness</span></h1></div><button className="theme-toggle" onClick={()=>setTheme(v=>v==='dark'?'light':'dark')} aria-label="Toggle theme">{theme==='dark'?'Light mode':'Dark mode'}</button><div className="header-pill">{liveTournament?`${liveTournament.season} SEASON · OFFICIAL`: '32 TEAMS · 31 GAMES'}</div></header>
    <details className="account-details"><summary>Account access <span>Sign in · Create account · Profile</span></summary><AuthPanel/></details>
    <section className="hero"><div><p className="eyebrow gold">THE ROAD TO THE CHAMPIONSHIP</p><h2>{champion ? `${champion.name} are champions.` : 'One bracket. One champion.'}</h2><p>{liveTournament?`${liveTournament.name} · Official bracket and results.`:'Build the field, play every matchup in CFB 27 Play Now, and enter the final scores here.'}</p></div><div className="progress-card"><div className="progress-top"><span>TOURNAMENT PROGRESS</span><b>{progress.completed}/31</b></div><div className="track"><i style={{width:`${progress.percent}%`}}/></div><small>{progress.percent}% complete</small></div></section>
    <details className="prediction-details"><summary>Make your predictions <span>Fill out your tournament bracket</span></summary><PredictionPanel/></details>
    <details className="leaderboard-details"><summary>Prediction leaderboard <span>Participant standings and points</span></summary><LeaderboardPanel/></details>
    <details className="history-details"><summary>Tournament history <span>Past champions and championship games</span></summary><HistoryPanel/></details>
    <details className="settings-details"><summary>Settings & notifications <span>Appearance, preferences, and in-app updates</span></summary><SettingsPanel onThemeChange={setTheme}/></details>
    <details className="admin-details"><summary>Admin Center <span>Private tournament management</span></summary><AdminPanel/></details>
    <nav className="tabs">{ROUND_NAMES.map((n,i)=><button className={round===i?'active':''} onClick={()=>{setRound(i);setSelected(null)}} key={n}>{['R32','Sweet 16','Elite 8','Final Four','Title'][i]}</button>)}</nav>
    {round<3 && <div className="regions">{REGIONS.map(r=><button className={region===r?'chosen':''} onClick={()=>setRegion(r)} key={r}>{r}</button>)}</div>}
    <section className="section-head"><div><p className="eyebrow">{liveTournament?'OFFICIAL TOURNAMENT':'TOURNAMENT PREVIEW'}</p><h2>{ROUND_NAMES[round]} {round<3?`· ${region} Region`:''}</h2></div><div className="section-tools"><span className="muted">{visible.filter(g=>g.status==='completed').length} of {visible.length} complete</span>{liveTournament&&<button className="quiet-save" disabled={refreshing} onClick={loadOfficialTournament}>{refreshing?'Refreshing…':'Refresh results'}</button>}</div></section>
    <div className="games">{visible.map(g=><article className="game" key={g.id}><div className="game-meta"><span>{g.region}</span><span>{g.status==='completed'?'FINAL':'UPCOMING'}</span></div>{[g.team1,g.team2].map((t,i)=><div className={`team ${t&&g.winnerId===t.id?'winner':''}`} key={i}><b className="seed">{t?.seed??'—'}</b><span>{t?.name??'Winner of previous game'}</span><strong>{t?(i===0?g.score1:g.score2)??'—':'—'}</strong></div>)}<div className="game-actions">{g.status==='completed'?<><span className="gold-text">Winner advances automatically</span>{!liveTournament&&<button className="text-button" onClick={()=>undo(g.id)}>Correct score</button>}</>:liveTournament?<span className="gold-text">Awaiting official result</span>:<button disabled={!g.team1||!g.team2} onClick={()=>{setSelected(g.id);setS1('');setS2('');setError('')}}>Enter final score</button>}</div></article>)}</div>
    {round===4&&champion&&<div className="champion"><span>🏆 NATIONAL CHAMPION</span><h2>{champion.name}</h2></div>}
    {selected&&game&&<div className="modal-backdrop"><div className="modal"><button className="close" onClick={()=>setSelected(null)}>×</button><p className="eyebrow gold">CONFIRM FINAL SCORE</p><h2>{game.team1.name} vs. {game.team2.name}</h2><p className="muted">The winner advances to the next round. Check the scores before saving.</p><div className="score-inputs"><label>{game.team1.name}<input type="number" min="0" value={s1} onChange={e=>setS1(e.target.value)}/></label><label>{game.team2.name}<input type="number" min="0" value={s2} onChange={e=>setS2(e.target.value)}/></label></div>{error&&<p className="error">{error}</p>}<button className="primary" onClick={save} disabled={s1===''||s2===''}>Confirm final score</button></div></div>}
    <footer>Saturday Madness <span>· {liveTournament?'Official tournament data':'Preview mode · Sample teams are placeholders until a bracket is published'}</span></footer>
  </main>
}
