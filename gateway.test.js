import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {service} from './server.js'
test('isolated HTTP protocol and durable storage, no provider calls',async t=>{
 const dir=mkdtempSync(tmpdir()+'/meet-')
 const key=()=>randomBytes(32).toString('hex')
 const config={db:dir+'/state',host:key(),guest:key(),owner:key()}
 let server
 async function start(){server=service(config);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))}
 const stop=()=>new Promise(resolve=>server.close(resolve))
 await start()
 t.after(async()=>{await stop();rmSync(dir,{recursive:true})})
 async function call(role,body,status=200){
   const r=await fetch('http://127.0.0.1:'+server.address().port+'/v1/meeting',{method:body?'POST':'GET',headers:{Authorization:'Bearer '+config[role],'Content-Type':'application/json'},body:JSON.stringify(body)})
   assert.equal(r.status,status)
   return r.json()
 }
 await call('unknown',undefined,401)
 assert.deepEqual((await call('guest')).events,[])
 const time=i=>new Date((Math.floor(Date.now()/60000)+i)*60000).toISOString().replace('.000Z','Z')
 const one={action:'propose',version:0,start:time(120)}
 await call('host',{...one,start:time(-1)},409)
 await call('host',one)
 await call('host',one,409)
 await call('host',{action:'accept',version:1},409)
 const other={...one,version:1,start:time(180)}
 await call('guest',other)
 await call('host',{action:'accept',version:2})
 await stop();await start()
 assert.equal((await call('owner')).events.at(-1).start,other.start)
 const book={action:'book',version:3,start:other.start}
 await call('guest',book,409)
 await call('owner',{...book,start:one.start},409)
 await call('owner',book,503)
 await call('guest',{action:'close',version:3})
 await call('owner',{...book,version:4},409)
})
