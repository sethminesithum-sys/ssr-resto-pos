import React from 'react';
const local=['localhost','127.0.0.1','[::1]'].includes(window.location.hostname);
const fallback=local?'http://127.0.0.1:5001/clothing/':'https://exquisite-adaptation-production-05de0707.up.railway.app/clothing/';
function adminURL(){
 try{const base=new URL(import.meta.env?.VITE_CLOTHING_URL||fallback);if((base.protocol!=='https:'&&!(local&&base.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(base.hostname)))||base.username||base.password||base.pathname!=='/clothing/'||base.search||base.hash)throw Error();return new URL('admin/',base).href}catch{return fallback+'admin/'}
}
export default function ClothingQuickLinks({admin=false}){
 if(!admin)return null;
 return <div style={{background:'#f3f5fd',borderBottom:'1px solid #dfe5f1',padding:'12px 24px',display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap',color:'#17283f'}}><strong>Clothing POS management</strong><a href={adminURL()} target="_blank" rel="noopener noreferrer" style={{display:'inline-block',background:'#4664da',color:'white',padding:'9px 15px',borderRadius:8,textDecoration:'none',fontWeight:650}}>Open Clothing Admin</a></div>
}
