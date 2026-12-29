import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'
import {gateway} from './server.js'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
test('Two owners and two API clients negotiate access over HTTP',async t=>{
 const dir=mkdtempSync(tmpdir()+'/pan-')
 const A='a'.repeat(48),B='b'.repeat(48)
 const start=async()=>{
   const s=gateway({db:dir+'/test.sqlite',keys:[A,B]}).listen(0,'127.0.0.1')
   await once(s,'listening')
   return s
 }
 let server=await start()
 t.after(()=>{server.close();rmSync(dir,{recursive:true})})
 const url=()=> 'http://127.0.0.1:'+server.address().port
 assert.equal((await (await fetch(url()+'/.well-known/pan.json')).json()).protocol,'pan/0.1')
 const call=async(auth,op,id,extra={},status=200)=>{
  const response=await fetch(url()+'/pan',{method:'POST',headers:{'Content-Type':'application/json',[auth.length===64?'X-PAN-Key':'X-PAN-Owner']:auth},body:JSON.stringify({op,id,...extra})})
  const result=await response.json()
  assert.equal(response.status,status,op+' '+JSON.stringify(result))
  return result
 }
 const a=(await call(A,'create',null,{name:'A',purpose:'Coordinate'})).id
 const b=(await call(B,'create',null,{name:'B',purpose:'Reply'})).id
 await call('unknown','list',null,{},401)
 await call(B,'read',a,{},404)
 const ka=(await call(A,'key',a)).token,kb=(await call(B,'key',b)).token
 await call(ka,'read',b,{},401)
 const old=await call(A,'invite',a)
 const {code}=await call(A,'invite',a)
 await call(B,'discover',b,old,404)
 assert.equal((await call(B,'discover',b,{code})).id,a)
 const {link}=await call(B,'request',b,{code})
 await call(B,'request',b,{code},409)
 await call(B,'approve',b,{link},409)
 await call(ka,'approve',a,{link},403)
 const msg={link,body:'Is Tuesday possible?',nonce:'first'}
 await call(ka,'send',a,msg,409)
 await call(A,'approve',a,{link})
 const first=await call(ka,'send',a,msg)
 assert.deepEqual(await call(ka,'send',a,msg),first)
 assert.equal((await call(kb,'read',b)).notes.length,1)
 await call(kb,'send',b,{link,body:'Yes',nonce:'second'})
 server.close();await once(server,'close');server=await start()
 assert.equal((await call(ka,'read',a,{after:first.seq})).notes[0].body,'Yes')
 const child=spawn(process.execPath,[fileURLToPath(new URL('./mcp.js',import.meta.url))],{env:{PAN_URL:url(),PAN_ID:a,PAN_KEY:ka}})
 const result=[]
 child.stdout.on('data',chunk=>result.push(chunk))
 const done=once(child,'close')
 for(const [i,method] of ['initialize','tools/list','tools/call'].entries()){
   child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:i,method,params:{name:'pan_read',arguments:{}}})+'\n')
 }
 child.stdin.end()
 assert.equal((await done)[0],0)
 const replies=Buffer.concat(result).toString().trim().split('\n').map(JSON.parse)
 assert.deepEqual(replies[1].result.tools.map(t=>t.name),['pan_read'])
 assert.equal(JSON.parse(replies[2].result.content[0].text).notes[1].body,'Yes')
 await call(A,'revoke',a)
 await call(ka,'read',a,{},401)
 await call(B,'remove',b,{link})
 await call(kb,'send',b,{...msg,nonce:'third'},409)
 assert.deepEqual((await call(kb,'read',b)).notes,[])
})
