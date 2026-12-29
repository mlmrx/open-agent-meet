import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {book} from './google.js'

export function transition(previous, role, input) {
  const {action,version,start}=input
  if(version!==(previous?.version??0)) throw Error('Refresh stale version')
  const event={version:version+1,role,action,at:new Date().toISOString()}
  if(action==='propose' && role!=='owner'){
    if(previous && !['closed','proposed','accepted'].includes(previous.action)) throw Error('Booking locked')
    if(previous?.action==='proposed' && previous.role===role) throw Error('Wait for peer or close')
    if(typeof start!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:00Z$/.test(start)
      ||!(Date.parse(start)>Date.now())||new Date(start).toISOString()!==start.replace('Z','.000Z')) throw Error('Use a future UTC minute')
    return {...event,action:'proposed',id:randomUUID().replaceAll('-',''),start}
  }
  if(!previous) throw Error('No proposal')
  const next={...event,id:previous.id,start:previous.start}
  if(action==='close' && ['proposed','accepted'].includes(previous.action)) return nextClosed(next)
  if(role!=='owner' && action==='accept' && previous.action==='proposed' && previous.role!==role && Date.parse(previous.start)>Date.now()) return {...next,action:'accepted'}
  if(action==='book' && role==='owner' && ['accepted','book'].includes(previous.action) && input.start===previous.start) return next
  throw Error('Invalid transition')
}
function nextClosed(event){return {...event,action:'closed'}}

export function service(config){
  const keys=['host','guest','owner'].map(r=>config[r])
  if(keys.some(k=>!k||!/^[A-Za-z0-9_-]{32,128}$/.test(k))||new Set(keys).size!==3)throw Error('Set three distinct private keys')
  const db=new DatabaseSync(config.db)
  db.exec('CREATE TABLE IF NOT EXISTS events(version INTEGER PRIMARY KEY, body TEXT NOT NULL)')
  const list=()=>db.prepare('SELECT body FROM events ORDER BY version').all().map(row=>JSON.parse(row.body))
  const append=e=>db.prepare('INSERT INTO events VALUES (?,?)').run(e.version,JSON.stringify(e))
  let pending=false
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'")
    function reply(code,data){res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
    const files={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']}
    if(Object.hasOwn(files,req.url)&&req.method==='GET'){
      const [path,type]=files[req.url]
      res.writeHead(200,{'Content-Type':type});return res.end(readFileSync(new URL(path,import.meta.url)))
    }
    if(req.url!=='/v1/meeting')return reply(404,{error:'Unknown route'})
    const role=['host','guest','owner'].find(r=>req.headers.authorization==='Bearer '+config[r])
    if(!role)return reply(401,{error:'Private key required'})
    if(req.method==='GET')return reply(200,{role,...(role==='owner'?{organizer:config.organizer,guest:config.guestEmail}:{}),minutes:30,events:list()})
    if(req.method!=='POST'||req.headers['content-type']!=='application/json')return reply(400,{error:'POST JSON required'})
    try{
      let body=''
      for await(const chunk of req){body+=chunk;if(body.length>2048)return reply(413,{error:'Too large'})}
      if(pending)return reply(409,{error:'Calendar request in progress'})
      const input=JSON.parse(body)
      const previous=list().at(-1)
      const event=transition(previous,role,input)
      if(event.action!=='book'){append(event);return reply(200,event)}
      if(!config.token||!config.guestEmail||!config.organizer)return reply(503,{error:'Calendar is not configured'})
      pending=true
      try{
        if(previous.action!=='book')append(event)
        const status=await book(config,event,previous.action==='book')
        const outcome={...event,version:previous.action==='book'?event.version:event.version+1,action:status,at:new Date().toISOString()}
        append(outcome)
        return reply(200,outcome)
      }catch(err){return reply(502,{error:err.message.startsWith('Calendar:')?err.message:'Calendar result uncertain. Retry reconciliation.'})}
      finally{pending=false}
    }catch(err){return reply(409,{error:err instanceof SyntaxError?'Invalid JSON':err.code?'Storage error':err.message})}
  })
  server.on('close',()=>db.close())
  return server
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  process.umask(0o077)
  const e=process.env
  service({db:e.DB||'meeting.sqlite',host:e.HOST_KEY,guest:e.GUEST_KEY,owner:e.OWNER_KEY,
    token:e.GOOGLE_ACCESS_TOKEN,guestEmail:e.GUEST_EMAIL,organizer:e.ORGANIZER_EMAIL})
    .listen(Number(e.PORT||8787),e.BIND||'127.0.0.1',()=>console.log('Meeting gateway ready'))
}
