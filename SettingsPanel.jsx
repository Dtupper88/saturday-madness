import React,{useEffect,useState} from 'react';
import {getMySettings,saveMySettings,getMyNotifications,markNotificationRead,markAllNotificationsRead} from './accountService.js';
import {supabase,supabaseConfigured} from './supabaseClient.js';

const defaults={games:true,results:true,predictions:true,leaderboard:true,announcements:true};
const labels={games:'Upcoming game reminders',results:'Final scores and winners',predictions:'Prediction points and bracket updates',leaderboard:'Leaderboard rank changes',announcements:'Tournament announcements and Selection Sunday'};

export default function SettingsPanel({onThemeChange}){
  const [settings,setSettings]=useState({theme:'dark',notification_preferences:defaults});
  const [notifications,setNotifications]=useState([]);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [signedIn,setSignedIn]=useState(false);
  async function refresh(){
    try{const [prefs,items]=await Promise.all([getMySettings(),getMyNotifications()]);setSettings({theme:prefs.theme??'dark',notification_preferences:{...defaults,...(prefs.notification_preferences??{})}});setNotifications(items);setSignedIn(true);onThemeChange?.(prefs.theme??'dark');setError('');}
    catch(e){setSignedIn(false);if(!String(e.message).includes('Sign in first'))setError(e.message);}
  }
  useEffect(()=>{
    if(!supabaseConfigured||!supabase)return;
    refresh();
    const {data:{subscription}}=supabase.auth.onAuthStateChange(()=>{refresh();});
    return ()=>subscription.unsubscribe();
  },[]);
  async function update(next){
    setBusy(true);setError('');setMessage('');
    try{const saved=await saveMySettings(next);setSettings({theme:saved.theme,notification_preferences:{...defaults,...saved.notification_preferences}});onThemeChange?.(saved.theme);setMessage('Your preferences are saved to your account.');}
    catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  async function toggle(key){await update({...settings,notification_preferences:{...settings.notification_preferences,[key]:!settings.notification_preferences[key]}});}
  async function changeTheme(theme){await update({...settings,theme});}
  async function readOne(id){try{await markNotificationRead(id);setNotifications(old=>old.map(n=>n.id===id?{...n,read_at:new Date().toISOString()}:n));}catch(e){setError(e.message);}}
  async function readAll(){try{await markAllNotificationsRead();setNotifications(old=>old.map(n=>({...n,read_at:n.read_at??new Date().toISOString()})));}catch(e){setError(e.message);}}
  if(!supabaseConfigured)return <section className="settings-panel"><p className="settings-note">Settings and notifications become available after the separate Saturday Madness database is connected.</p></section>;
  if(!signedIn)return <section className="settings-panel"><p className="settings-note">Sign in to manage your preferences and view in-app notifications.</p>{error&&<p className="error">{error}</p>}</section>;
  const unread=notifications.filter(n=>!n.read_at).length;
  return <section className="settings-panel">
    <div className="settings-heading"><div><p className="eyebrow gold">YOUR EXPERIENCE</p><h2>Account settings</h2></div><span className="settings-unread">{unread} unread</span></div>
    <div className="settings-card"><h3>Appearance</h3><p>Choose the look used on this device when you're signed in.</p><div className="theme-options"><button className={settings.theme==='dark'?'selected':''} onClick={()=>changeTheme('dark')} disabled={busy}>Dark mode</button><button className={settings.theme==='light'?'selected':''} onClick={()=>changeTheme('light')} disabled={busy}>Light mode</button></div></div>
    <div className="settings-card"><h3>Notification preferences</h3><p>Choose which updates should appear in your in-app notification center. Email is not used for tournament notifications.</p><div className="preference-list">{Object.entries(labels).map(([key,label])=><label className="preference-row" key={key}><span>{label}</span><input type="checkbox" checked={!!settings.notification_preferences[key]} onChange={()=>toggle(key)} disabled={busy}/></label>)}</div><small className="settings-note">Phone push notifications will be enabled after the secure push-delivery service is configured. These preferences already control the in-app notification categories.</small></div>
    <div className="settings-card"><div className="notification-heading"><h3>In-app notifications</h3><button className="quiet-save" onClick={readAll} disabled={!unread}>Mark all read</button></div>{notifications.length===0?<p className="settings-note">No notifications yet. Tournament updates will appear here.</p>:<div className="notification-list">{notifications.map(n=><article className={`notification-item ${n.read_at?'read':''}`} key={n.id}><div><strong>{n.title}</strong><p>{n.body}</p><small>{new Date(n.created_at).toLocaleString()}</small></div>{!n.read_at&&<button className="quiet-save" onClick={()=>readOne(n.id)}>Mark read</button>}</article>)}</div>}</div>
    {message&&<p className="success-message">{message}</p>}{error&&<p className="error">{error}</p>}
  </section>;
}
