import React,{useEffect,useState} from 'react';
import {getTournamentHistory} from './accountService.js';

export default function HistoryPanel(){
  const [items,setItems]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
  async function load(){setLoading(true);setError('');try{setItems(await getTournamentHistory());}catch(e){setError(e.message||'Unable to load tournament history.');}finally{setLoading(false);}}
  useEffect(()=>{load();},[]);
  return <section className="history-panel">
    <div className="history-heading"><div><p className="eyebrow gold">THE RECORD BOOK</p><h2>Tournament history</h2><p className="account-note">Past champions, championship matchups, and tournament progress.</p></div><button className="quiet-save" onClick={load} disabled={loading}>Refresh</button></div>
    {loading?<p className="account-note">Loading seasons…</p>:error?<p className="error">{error}</p>:items.length===0?<p className="account-note">No published tournament history yet. Seasons will appear here after Selection Sunday.</p>:<div className="history-list">{items.map(t=><article className="history-card" key={t.id}><div className="history-season"><span>{t.season}</span><small>{t.status.replaceAll('_',' ')}</small></div><div className="history-main"><h3>{t.champion||'Champion not yet decided'}</h3><p>{t.champion?'National champion':`${t.completed} of ${t.total} games completed`}</p>{t.final&&<div className="history-final">{t.final.teams1?.name||'TBD'} <b>{t.final.score1??'—'}</b><span>vs.</span><b>{t.final.score2??'—'}</b> {t.final.teams2?.name||'TBD'}</div>}{t.runnerUp&&<small>Runner-up: {t.runnerUp}</small>}</div><div className="history-progress">{t.completed}/{t.total}<small>games played</small></div></article>)}</div>}
  </section>;
}
