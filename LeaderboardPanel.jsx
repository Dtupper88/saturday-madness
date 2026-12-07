import React, {useEffect, useState} from 'react';
import {getLeaderboard, getPublishedTournaments} from './accountService.js';
import {supabaseConfigured} from './supabaseClient.js';

export default function LeaderboardPanel(){
  const [tournaments,setTournaments]=useState([]);
  const [tournamentId,setTournamentId]=useState('');
  const [entries,setEntries]=useState([]);
  const [query,setQuery]=useState('');
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');

  useEffect(()=>{
    if(!supabaseConfigured) return;
    let active=true;
    getPublishedTournaments().then(rows=>{
      if(!active)return;
      setTournaments(rows);
      if(rows.length)setTournamentId(rows[0].id);
    }).catch(e=>{if(active)setError(e.message??'Unable to load tournaments.');});
    return ()=>{active=false;};
  },[]);

  useEffect(()=>{
    if(!tournamentId)return;
    let active=true;setLoading(true);setError('');
    getLeaderboard(tournamentId).then(rows=>{if(active)setEntries(rows);})
      .catch(e=>{if(active){setEntries([]);setError(e.message??'Unable to load leaderboard.');}})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[tournamentId]);

  const filtered=entries.filter(row=>String(row.display_name??'').toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="leaderboard-panel">
    <div className="leaderboard-heading"><div><p className="eyebrow gold">THE COMPETITION</p><h2>Prediction leaderboard</h2></div><span className="muted">10 · 20 · 40 · 80 · 160 points</span></div>
    {!supabaseConfigured?<p className="account-note">The leaderboard will appear after the separate Saturday Madness database is connected.</p>:<>
      {tournaments.length>0&&<div className="leaderboard-controls"><select aria-label="Choose tournament" value={tournamentId} onChange={e=>setTournamentId(e.target.value)}>{tournaments.map(t=><option value={t.id} key={t.id}>{t.name||`${t.season} Tournament`}</option>)}</select><input aria-label="Search participants" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search display names"/></div>}
      {loading?<p className="account-note">Loading standings…</p>:error?<p className="error">{error}</p>:filtered.length===0?<p className="account-note">{tournaments.length?'No submitted prediction brackets are on the leaderboard yet.':'No published tournament is available yet.'}</p>:<div className="leaderboard-scroll"><table className="leaderboard-table"><thead><tr><th>Rank</th><th>Participant</th><th>Points</th><th>Correct</th><th>Accuracy</th><th>Predicted champion</th></tr></thead><tbody>{filtered.map((row,i)=><tr key={row.bracket_id}><td><span className={`rank-number ${row.rank===1?'top-rank':''}`}>{row.rank??i+1}</span></td><td className="participant-name">{row.display_name}</td><td className="points-cell">{row.points??0}</td><td>{row.correct_picks??0}/{row.graded_picks??0}</td><td>{Number(row.accuracy??0).toFixed(1)}%</td><td>{row.predicted_champion_name??'—'}</td></tr>)}</tbody></table></div>}
      <p className="leaderboard-footnote">Standings update from completed official games. Championship-score tiebreakers apply after points.</p>
    </>}
  </section>;
}
