import React, { useEffect, useState, useRef } from 'react';
import './ClothingOnboarding.css';

const local = ['localhost','127.0.0.1','[::1]'].includes(window.location.hostname);
const fallback = local ? 'http://127.0.0.1:5001/clothing/' : 'https://exquisite-adaptation-production-05de0707.up.railway.app/clothing/';
function baseURL() {
  try {
    const b = new URL(import.meta.env?.VITE_CLOTHING_URL || fallback);
    if ((b.protocol !== 'https:' && !(local && b.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(b.hostname))) || b.username || b.password || b.pathname !== '/clothing/' || b.search || b.hash) throw Error();
    return b;
  } catch { return new URL(fallback); }
}
const clothing = path => new URL(path || './', baseURL()).href;
const endpoint = path => new URL('../api/clothing/' + path, baseURL()).href;
const codeFromName = s => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40);
const initial = {name:'',phone:'',address:'',ownerName:'',ownerPhone:'',ownerEmail:'',shop:'',username:'',password:'',confirm:''};

function Icon({type}) {
  const paths={
    shirt:<><path d="M8 4 4 5 1.5 9l4 3L7 10v10h10V10l1.5 2 4-3L20 5l-4-1c-1 3-7 3-8 0Z"/></>,
    download:<><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></>,
    check:<path d="m5 12 4 4L19 6"/>,
    monitor:<><rect x="3" y="3" width="18" height="13" rx="2"/><path d="M8 21h8m-4-5v5"/></>,
    arrow:<path d="M5 12h14m-6-6 6 6-6 6"/>,
    store:<><path d="M3 10 5 3h14l2 7v2a3 3 0 0 1-5 2 3 3 0 0 1-4 0 3 3 0 0 1-4 0 3 3 0 0 1-5-2Zm2 5v6h14v-6"/><path d="M9 21v-5h6v5"/></>,
  };
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[type]}</svg>;
}
function Field({name,label,type='text',value,onChange,placeholder,autoComplete,pattern,maxLength,minLength,required=true,wide=false,help}) {
  return <label className={'ssr-cl-field'+(wide?' ssr-cl-wide':'')}><span>{label}</span><input name={name} type={type} value={value} onChange={onChange} placeholder={placeholder} autoComplete={autoComplete} pattern={pattern} maxLength={maxLength} minLength={minLength} required={required}/>{help&&<small>{help}</small>}</label>;
}
export default function ClothingOnboarding() {
  const [form,setForm]=useState(initial),[codeEdited,setCodeEdited]=useState(false),[samePhone,setSamePhone]=useState(true);
  const [registered,setRegistered]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [download,setDownload]=useState({loading:true,available:false}),[downloadError,setDownloadError]=useState('');
  const submitLock=useRef(false);
  const downloadRef=useRef(null);
  const requestRef=useRef(0);
  async function checkDownload() {
    const id=++requestRef.current;
    setDownload(d=>({...d,loading:true}));setDownloadError('');
    try{
      const res=await fetch(clothing('download-info'),{credentials:'omit',cache:'no-store'});
      if(!res.ok)throw Error();
      const result=await res.json();
      if(id===requestRef.current)setDownload({loading:false,available:result.success===true&&result.available===true,test:result.test===true,bytes:result.bytes,sha256:result.sha256});
    }catch{if(id===requestRef.current){setDownload({loading:false,available:false});setDownloadError('Cannot reach the download server. Please retry.');}}
  }
  useEffect(()=>{checkDownload();return()=>{requestRef.current++}},[]);
  useEffect(()=>{if(registered){downloadRef.current?.scrollIntoView({behavior:'smooth',block:'start'});checkDownload()}},[registered]);
  const change=e=>{
    const {name,value}=e.target;
    if(name==='shop'){setCodeEdited(true);setForm(f=>({...f,shop:value.toLowerCase()}));return}
    setForm(f=>({...f,[name]:value,...(name==='name'&&!codeEdited?{shop:codeFromName(value)}:{})}));
  };
  async function register(e){
    e.preventDefault();if(submitLock.current)return;setError('');
    if(!/^[a-z0-9-]{3,40}$/.test(form.shop.trim().toLowerCase())){setError('Shop code: use 3–40 letters, digits or hyphens.');return}
    if(!/^[a-z0-9._-]{3,40}$/.test(form.username.trim().toLowerCase())){setError('Username: use 3–40 letters, digits, dots, underscores or hyphens.');return}
    if(form.password!==form.confirm){setError('Passwords do not match.');return}
    if(form.password.length<12||new TextEncoder().encode(form.password).length>72){setError('Use a password of at least 12 characters and at most 72 bytes.');return}
    submitLock.current=true;setBusy(true);
    const {confirm,...fields}=form;
    const payload={...fields,shop:fields.shop.trim().toLowerCase(),username:fields.username.trim().toLowerCase(),ownerEmail:fields.ownerEmail.trim().toLowerCase(),ownerPhone:samePhone?fields.phone:fields.ownerPhone};
    try{
      let res;
      try{res=await fetch(endpoint('register'),{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})}
      catch{throw Error('Cannot connect to the registration server. Check your internet or open direct registration below.')}
      let data;try{data=await res.json()}catch{throw Error('Registration server did not return a valid response.')}
      if(!res.ok||data.success!==true)throw Error(typeof data.error==='string'?data.error:'Registration could not be completed.');
      setRegistered({name:fields.name,code:data.data.code,username:data.data.username,email:payload.ownerEmail});
      setForm(initial);setCodeEdited(false);setSamePhone(true);
    }catch(e){setError(e.message)}
    finally{submitLock.current=false;setBusy(false)}
  }
  const field=(name,label,props={})=><Field name={name} label={label} value={form[name]} onChange={change} {...props}/>;
  return <section className="ssr-cl-onboarding" aria-label="Clothing POS registration and downloads">
    <div className="ssr-cl-container">
      <section id="clothing-register" className="ssr-cl-register">
        <div className="ssr-cl-intro">
          <div className="ssr-cl-icon"><Icon type="shirt"/></div>
          <h2>Set up your clothing shop</h2>
          <p>Create your shop account once. Use it in the Windows app or open the POS in your browser.</p>
          <div className="ssr-cl-benefits">
            <div><Icon type="check"/><span>Size and colour inventory</span></div>
            <div><Icon type="check"/><span>Fast billing and receipt printing</span></div>
            <div><Icon type="check"/><span>Separate owner and cashier accounts</span></div>
          </div>
          <a className="ssr-cl-textlink" href={clothing()}>Already registered? Sign in <Icon type="arrow"/></a>
        </div>
        {registered ? <div className="ssr-cl-card ssr-cl-success" role="status">
          <div className="ssr-cl-icon success"><Icon type="check"/></div>
          <h3>{registered.name} is ready</h3><p>Your shop account was created successfully.</p>
          <dl><div><dt>Shop code</dt><dd>{registered.code}</dd></div><div><dt>Owner username</dt><dd>{registered.username}</dd></div><div><dt>Email</dt><dd>{registered.email}</dd></div></dl>
          <a href="#clothing-download" className="ssr-cl-primary">Continue to download <Icon type="arrow"/></a>
          <a href={clothing()} className="ssr-cl-textlink">Open in browser</a>
        </div> : <form className="ssr-cl-card" onSubmit={register}>
          <h3>Register your shop</h3>
          <div className="ssr-cl-group-title"><Icon type="store"/> Shop information</div>
          <div className="ssr-cl-fields">
            {field('name','Shop name',{placeholder:'e.g. Fashion House',autoComplete:'organization',maxLength:100})}
            {field('phone','Shop telephone',{type:'tel',placeholder:'07X XXX XXXX',autoComplete:'tel',maxLength:30})}
            {field('address','Shop address',{placeholder:'Street, town',autoComplete:'street-address',maxLength:200,wide:true})}
          </div>
          <div className="ssr-cl-group-title"><Icon type="check"/> Owner account</div>
          <div className="ssr-cl-fields">
            {field('ownerName','Owner full name',{autoComplete:'name',maxLength:100})}
            {field('ownerEmail','Email address',{type:'email',autoComplete:'email',maxLength:120})}
            <label className="ssr-cl-check ssr-cl-wide"><input type="checkbox" checked={samePhone} onChange={e=>setSamePhone(e.target.checked)}/> Use shop telephone for owner contact</label>
            {!samePhone&&field('ownerPhone','Owner telephone',{type:'tel',autoComplete:'tel',maxLength:30,wide:true})}
            {field('shop','Unique shop code',{placeholder:'fashion-house',minLength:3,maxLength:40,help:'Choose any unused code, letters, numbers or hyphens.'})}
            {field('username','Login username',{placeholder:'e.g. fashion-owner',minLength:3,maxLength:40,autoComplete:'username'})}
            {field('password','Password',{type:'password',minLength:12,maxLength:72,autoComplete:'new-password',help:'At least 12 characters.'})}
            {field('confirm','Confirm password',{type:'password',minLength:12,maxLength:72,autoComplete:'new-password'})}
          </div>
          {error&&<p className="ssr-cl-error" role="alert">{error} <a href={clothing('#register')}>Open direct registration</a></p>}
          <button className="ssr-cl-primary ssr-cl-full" disabled={busy} type="submit">{busy?'Creating your shop…':'Create shop account'} <Icon type="arrow"/></button>
          <p className="ssr-cl-fine">Use your registered email or username and password to sign in.</p>
        </form>}
      </section>
      <section id="clothing-download" className="ssr-cl-download" ref={downloadRef}>
        <div className="ssr-cl-download-copy">
          <div className="ssr-cl-icon"><Icon type="monitor"/></div>
          <h2>Clothing POS for Windows</h2>
          <p>Install the dedicated desktop application. Sign in with your shop account and start billing.</p>
          <div className="ssr-cl-pill">Windows x64 <span>·</span> Online connection required</div>
        </div>
        <div className="ssr-cl-download-card">
          <div><strong>Windows installer (.exe)</strong><small>{download.available&&download.bytes?(download.bytes/1024/1024).toFixed(1)+' MB • ':''}{download.test?'Local test build':'Clothing POS only'}</small></div>
          {download.available?<a className="ssr-cl-primary" href={clothing('download/windows')} download><Icon type="download"/> Download setup (.exe)</a>:<button className="ssr-cl-secondary" type="button" disabled={download.loading} onClick={checkDownload}>{download.loading?'Checking installer…':'Check download availability'}</button>}
          {downloadError&&<small role="alert">{downloadError}</small>}
          {!download.loading&&!download.available&&!downloadError&&<small>The installer has not been published yet. Use the browser version for now.</small>}
          {download.test&&download.available&&<small>This local test setup requires the development PC and its running local backend.</small>}
          {download.available&&download.sha256&&<details className="ssr-cl-hash"><summary>Installer checksum (SHA-256)</summary><code>{download.sha256}</code></details>}
          <a className="ssr-cl-textlink" href={clothing()}>Use in web browser <Icon type="arrow"/></a>
        </div>
      </section>
    </div>
  </section>;
}
