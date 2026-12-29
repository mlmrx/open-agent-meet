import {gateway} from './server.js'
import {exchange} from './bridge.js'
import {once} from 'node:events'
import test from 'node:test'
import assert from 'node:assert/strict'
test('Independent gateways relay proposals and replies once and respect disconnect',async t=>{
 async function setup(){
  const owner=crypto.randomUUID().replaceAll('-','').repeat(2)
  const server=gateway({keys:[owner],db:':memory:'}).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const origin='http://127.0.0.1:'+server.address().port
  async function call(op,id,extra={}){
   const r=await fetch(origin+'/pan',{method:'POST',headers:{'Content-Type':'application/json','X-PAN-Owner':owner},body:JSON.stringify({op,id,...extra})})
   assert.ok(r.ok)
   return r.json()
  }
  const {id}=await call('create',null,{name:'Relay',purpose:'Forward'})
  const {id:peer}=await call('create',null,{name:'Participant',purpose:'Meeting'})
  const {link}=await call('request',peer,await call('invite',id))
  await call('approve',id,{link})
  return {origin,id,peer,link,key:(await call('key',id)).token,
   send:body=>call('send',peer,{link,body,nonce:crypto.randomUUID()}),
   inbox:async()=> (await call('read',peer)).notes.map(n=>n.body),
   close:()=>call('remove',peer,{link})}
 }
 const a=await setup(),b=await setup()
 await a.send('Tuesday at 10 UTC?')
 await exchange(a,b)
 assert.deepEqual(await b.inbox(),['Tuesday at 10 UTC?'])
 await b.send('Agreed')
 await exchange(a,b)
 await exchange(a,b)
 assert.deepEqual(await a.inbox(),['Tuesday at 10 UTC?','Agreed'])
 assert.deepEqual(await b.inbox(),await a.inbox())
 await b.close()
 await assert.rejects(exchange(a,b),/Verify/)
})
