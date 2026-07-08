
import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import seedCustomers from "./seedCustomers.json";
import "./styles.css";

const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);

function parseMDY(s){ if(!s) return null; const p=s.split("/"); if(p.length!==3)return null; let y=Number(p[2]); if(y<100)y+=2000; return new Date(y,Number(p[0])-1,Number(p[1])); }
function parseIso(s){ if(!s)return null; const p=s.split("-").map(Number); return new Date(p[0],p[1]-1,p[2]); }
function toIso(d){ return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function fmtIso(s){ const d=parseIso(s); if(!d)return ""; return String(d.getMonth()+1).padStart(2,"0")+"/"+String(d.getDate()).padStart(2,"0")+"/"+d.getFullYear(); }
function addMonths(d,m){ const x=new Date(d); const day=x.getDate(); x.setMonth(x.getMonth()+m); if(x.getDate()!==day)x.setDate(0); return x; }
function rolledExp(c){ const base=parseMDY(c.service_expiration); if(!base)return null; const today=new Date(); today.setHours(0,0,0,0); let exp=new Date(today.getFullYear(),base.getMonth(),base.getDate()); if(exp<today)exp.setFullYear(exp.getFullYear()+1); return exp; }
function cycle(c){ const exp=rolledExp(c); if(!exp)return null; return { six: toIso(addMonths(exp,-6)), exp: toIso(exp) }; }
function monthKey(iso){ const d=parseIso(iso); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0"); }
function monthLabel(key){ const [y,m]=key.split("-").map(Number); return new Date(y,m-1,1).toLocaleString(undefined,{month:"long",year:"numeric"}); }

function App(){
  const [session,setSession]=useState(null);
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [mode,setMode]=useState("login");
  const [customers,setCustomers]=useState([]);
  const [inspections,setInspections]=useState([]);
  const [photos,setPhotos]=useState([]);
  const [tab,setTab]=useState("dashboard");
  const [modal,setModal]=useState(null);
  const [notes,setNotes]=useState("");
  const [files,setFiles]=useState([]);
  const [loading,setLoading]=useState(false);

  useEffect(()=>{ supabase.auth.getSession().then(({data})=>setSession(data.session)); const {data}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s)); return ()=>data.subscription.unsubscribe(); },[]);
  useEffect(()=>{ if(session) load(); },[session]);

  async function auth(e){ e.preventDefault(); setLoading(true); const r = mode==="login" ? await supabase.auth.signInWithPassword({email,password}) : await supabase.auth.signUp({email,password}); setLoading(false); if(r.error) alert(r.error.message); }
  async function load(){ const [c,i,p]=await Promise.all([supabase.from("customers").select("*").is("deleted_at",null).order("city"), supabase.from("inspections").select("*").order("completed_date",{ascending:false}), supabase.from("inspection_photos").select("*")]); setCustomers(c.data||[]); setInspections(i.data||[]); setPhotos(p.data||[]); }
  async function seed(){ if(!confirm("Import 104 accounts?"))return; const rows=seedCustomers.map(c=>({...c,user_id:session.user.id})); const {error}=await supabase.from("customers").insert(rows); if(error)alert(error.message); else load(); }
  function isDone(id,type,due){ return inspections.some(i=>i.customer_id===id && i.due_type===type && monthKey(i.due_date)===monthKey(due)); }
  const open=useMemo(()=>customers.filter(c=>c.active).flatMap(c=>{ const cy=cycle(c); if(!cy)return []; return [{c,type:"6-month inspection",due:cy.six},{c,type:"Renewal / expiration inspection",due:cy.exp}].filter(x=>!isDone(c.id,x.type,x.due)); }),[customers,inspections]);
  async function complete(e){ e.preventDefault(); if(!files.length){alert("Photo required"); return;} const {data:ins,error}=await supabase.from("inspections").insert({customer_id:modal.c.id,user_id:session.user.id,due_type:modal.type,due_date:modal.due,completed_date:toIso(new Date()),notes,photo_count:files.length}).select().single(); if(error){alert(error.message);return;} for(const f of files){ const path=`${session.user.id}/${ins.id}/${Date.now()}-${f.name}`; const up=await supabase.storage.from("inspection-photos").upload(path,f); if(!up.error) await supabase.from("inspection_photos").insert({inspection_id:ins.id,customer_id:modal.c.id,user_id:session.user.id,storage_path:path}); } setModal(null); setFiles([]); setNotes(""); load(); }
  async function addCustomer(e){ e.preventDefault(); const form=new FormData(e.currentTarget); const row=Object.fromEntries(form.entries()); row.user_id=session.user.id; row.active=true; row.service_expiration=fmtIso(row.service_expiration); const {error}=await supabase.from("customers").insert(row); if(error)alert(error.message); else {e.currentTarget.reset(); load(); setTab("customers");} }

  if(!session) return <div className="login"><form onSubmit={auth}><h1>Florida Aerobic Service Manager</h1><input placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} /><input placeholder="Password" type="password" value={password} onChange={e=>setPassword(e.target.value)} /><button>{mode==="login"?"Login":"Create Account"}</button><button type="button" className="ghost" onClick={()=>setMode(mode==="login"?"signup":"login")}>{mode==="login"?"Create account":"Back to login"}</button></form></div>;

  return <div><header><h1>Florida Aerobic Service Manager</h1><button onClick={()=>supabase.auth.signOut()}>Logout</button></header><nav>{["dashboard","due","completed","customers","add"].map(t=><button className={tab===t?"active":""} onClick={()=>setTab(t)}>{t}</button>)}</nav><main>
    {customers.length===0 && <section className="panel"><h2>Import Starter Data</h2><button onClick={seed}>Import 104 Mr Septic Accounts</button></section>}
    {tab==="dashboard"&&<section className="cards"><div><b>{customers.length}</b><span>Customers</span></div><div><b>{open.length}</b><span>Open Inspections</span></div><div><b>{inspections.length}</b><span>Completed</span></div></section>}
    {tab==="due"&&<section>{Object.entries(open.reduce((a,x)=>{const k=monthKey(x.due);(a[k]||=[]).push(x);return a;},{})).sort().map(([m,items])=><div className="month"><h2>{monthLabel(m)}</h2>{items.map(x=><div className="row"><div><b>{x.c.name}</b><span>{x.c.address}, {x.c.city}</span></div><div>{x.type}<br/>Due {fmtIso(x.due)}</div><button onClick={()=>setModal(x)}>Start Inspection</button></div>)}</div>)}</section>}
    {tab==="completed"&&<section className="panel"><table><tbody>{inspections.map(i=>{const c=customers.find(c=>c.id===i.customer_id)||{}; const count=photos.filter(p=>p.inspection_id===i.id).length; return <tr><td>{fmtIso(i.completed_date)}</td><td>{c.name}<br/>{c.address}</td><td>{i.due_type}</td><td>{count} photos</td></tr>})}</tbody></table></section>}
    {tab==="customers"&&<section className="panel"><table><tbody>{customers.map(c=><tr><td>{c.name}<br/>{c.permit_number}</td><td>{c.address}<br/>{c.city}</td><td>{c.system_type}</td><td>{c.service_expiration}</td></tr>)}</tbody></table></section>}
    {tab==="add"&&<section className="panel"><form className="grid" onSubmit={addCustomer}>{["permit_number","name","address","city","zip","phone","email","system_type"].map(k=><input name={k} placeholder={k.replace("_"," ")} />)}<input type="date" name="service_expiration" required/><button>Add Customer</button></form></section>}
  </main>{modal&&<div className="modal"><form onSubmit={complete}><h2>Complete Inspection</h2><p>{modal.c.name}<br/>{modal.c.address}<br/>{modal.type}</p><textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Notes"/><input type="file" multiple accept="image/*" onChange={e=>setFiles([...e.target.files])} required/><button>Complete</button><button type="button" className="ghost" onClick={()=>setModal(null)}>Cancel</button></form></div>}</div>
}
createRoot(document.getElementById("root")).render(<App/>);
