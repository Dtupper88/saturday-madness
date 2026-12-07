import React, {useEffect, useState} from 'react';
import {getMyProfile, signIn, signOut, signUpWithDisplayName, updateMyDisplayName} from './accountService.js';
import {supabase, supabaseConfigured} from './supabaseClient.js';

export default function AuthPanel(){
  const [session,setSession]=useState(null);
  const [profile,setProfile]=useState(null);
  const [mode,setMode]=useState('signin');
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [displayName,setDisplayName]=useState('');
  const [newName,setNewName]=useState('');
  const [editingName,setEditingName]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');

  useEffect(()=>{
    if(!supabaseConfigured||!supabase) return;
    let active=true;
    supabase.auth.getSession().then(async ({data,error:sessionError})=>{
      if(!active) return;
      if(sessionError){setError(sessionError.message);return;}
      setSession(data.session);
      if(data.session){
        try{const p=await getMyProfile();if(active){setProfile(p);setNewName(p?.display_name??'');}}
        catch(e){if(active)setError(e.message);}
      }
    });
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,nextSession)=>{
      setSession(nextSession);
      if(!nextSession){setProfile(null);return;}
      // Defer the profile request until Supabase finishes its auth callback.
      Promise.resolve().then(async()=>{
        try{const p=await getMyProfile();if(active){setProfile(p);setNewName(p?.display_name??'');}}
        catch(e){if(active)setError(e.message);}
      });
    });
    return ()=>{active=false;subscription.unsubscribe();};
  },[]);

  async function submit(event){
    event.preventDefault();setBusy(true);setError('');setMessage('');
    try{
      if(mode==='signup'){
        const result=await signUpWithDisplayName({email,password,displayName});
        if(!result.session) setMessage('Account created. Check your inbox if email confirmation is required, then sign in.');
        else setMessage('Your account is ready.');
      }else{
        await signIn({email,password});setMessage('Signed in successfully.');
      }
      setPassword('');
    }catch(e){setError(e.message??'Unable to complete that request.');}
    finally{setBusy(false);}
  }
  async function saveName(){
    setBusy(true);setError('');setMessage('');
    try{const p=await updateMyDisplayName(newName);setProfile(p);setEditingName(false);setMessage('Display name updated.');}
    catch(e){setError(e.message??'Unable to update display name.');}
    finally{setBusy(false);}
  }
  async function logout(){
    setBusy(true);setError('');setMessage('');
    try{await signOut();setMessage('You are signed out.');}
    catch(e){setError(e.message??'Unable to sign out.');}
    finally{setBusy(false);}
  }

  return <section className="account-panel">
    <div className="account-heading"><div><p className="eyebrow gold">PARTICIPANT ACCOUNT</p><h2>{session?'Your account':'Sign in or join the tournament'}</h2></div><span className={`connection-dot ${supabaseConfigured?'connected':''}`}>{supabaseConfigured?'DATABASE READY':'SETUP PENDING'}</span></div>
    {!supabaseConfigured ? <p className="account-note">Accounts will be available after the separate Saturday Madness Supabase project is connected. No DT Ranks credentials are used here.</p> : session ? <div className="signed-in">
      <div className="profile-line"><div className="avatar">{(profile?.display_name??session.user.email??'P').slice(0,1).toUpperCase()}</div><div><strong>{profile?.display_name??'Loading profile…'}</strong><small>{session.user.email} · {profile?.role==='admin'?'Administrator':'Participant'}</small></div></div>
      {editingName?<div className="inline-edit"><input aria-label="New display name" value={newName} maxLength={24} onChange={e=>setNewName(e.target.value)} placeholder="3–24 characters"/><button onClick={saveName} disabled={busy}>Save</button><button className="quiet" onClick={()=>{setEditingName(false);setNewName(profile?.display_name??'')}}>Cancel</button></div>:<div className="account-actions"><button className="quiet" onClick={()=>setEditingName(true)}>Change display name</button><button className="quiet" onClick={logout} disabled={busy}>Sign out</button></div>}
    </div> : <form className="auth-form" onSubmit={submit}>
      <div className="auth-switch"><button type="button" className={mode==='signin'?'selected':''} onClick={()=>{setMode('signin');setError('');setMessage('')}}>Sign in</button><button type="button" className={mode==='signup'?'selected':''} onClick={()=>{setMode('signup');setError('');setMessage('')}}>Create account</button></div>
      {mode==='signup'&&<label>Display name<input value={displayName} onChange={e=>setDisplayName(e.target.value)} minLength={3} maxLength={24} required placeholder="Choose a public name"/></label>}
      <label>Email<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="you@example.com"/></label>
      <label>Password<input type="password" autoComplete={mode==='signup'?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} minLength={6} required placeholder="At least 6 characters"/></label>
      <button className="primary" type="submit" disabled={busy}>{busy?'Please wait…':mode==='signup'?'Create account':'Sign in'}</button>
      <p className="account-note">Your email stays private. Other participants see your display name.</p>
    </form>}
    {message&&<p className="success-message">{message}</p>}{error&&<p className="error account-error">{error}</p>}
  </section>;
}
