import {pathToFileURL} from 'node:url'
import {digest} from './core.js'

// Each side is a dedicated, owner-approved relay profile with one active link.
export async function exchange(left,right){
 async function call(side,op,extra={}){
  const {origin,id,key}=side,u=new URL(origin)
  if(origin!==u.origin || (u.protocol!=='https:' && !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) || !key || !id) throw Error('Invalid gateway settings')
  const r=await fetch(origin+'/pan',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{'Content-Type':'application/json','X-PAN-Key':key},body:JSON.stringify({id,op,...extra})})
  if(!r.ok)throw Error('Gateway refused '+op+' ('+r.status+')')
  return r.json()
 }
 if(left.origin===right.origin)throw Error('Two distinct origins required')
 async function read(side,after=0){
  const page=await call(side,'read',{after})
  if(page.me.id!==side.id || page.links.length!==1 || page.links[0].id!==side.link || page.links[0].peer!==side.peer)throw Error('Verify dedicated link and peer')
  return page.notes
 }
 const pages=await Promise.all([read(left),read(right)])
 async function forward(a,b,notes){
  while(notes.length){
   for(const n of notes){
    if(n.author!==a.peer || n.link!==a.link)continue
    const nonce=await digest(JSON.stringify([a.origin,a.link,a.peer,n.seq]))
    await call(b,'send',{link:b.link,body:n.body,nonce})
   }
   if(notes.length<100)return
   notes=await read(a,notes.at(-1).seq)
  }
 }
 await forward(left,right,pages[0])
 await forward(right,left,pages[1])
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 await exchange(JSON.parse(process.env.PAN_LEFT),JSON.parse(process.env.PAN_RIGHT))
}
