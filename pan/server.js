import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {network,digest} from './core.js'
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8')
export function gateway({db,keys,origin}){
 const accounts=new Set(keys)
 if(!keys.length||accounts.size!==keys.length||keys.some(k=>!/^[A-Za-z0-9_-]{40,128}$/.test(k)))throw Error('Set PAN_OWNERS to distinct random keys of at least 40 characters')
 const sql=new DatabaseSync(db)
 sql.exec('PRAGMA busy_timeout=5000')
 if(!sql.prepare("SELECT name FROM sqlite_master WHERE name='agents'").get())sql.exec('BEGIN;'+read('schema.sql')+'COMMIT;')
 const adapter={prepare(query){const s=sql.prepare(query);return {bind(...args){return {
   run:()=>({meta:s.run(...args)}),first:()=>s.get(...args),all:()=>({results:s.all(...args)})
 }}}}}
 const server=createServer(async(req,res)=>{
  try{
   if(req.url==='/'){
    res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"})
    return res.end(read('page.html'))
   }
   const chunks=[];let size=0
   for await(const c of req){size+=c.length;if(size>32768){res.writeHead(413);return res.end()}chunks.push(c)}
   const key=req.headers['x-pan-owner']
   const request=new Request((origin||'http://127.0.0.1:'+server.address().port)+req.url,{headers:req.headers,method:req.method,body:size?Buffer.concat(chunks):undefined})
   const result=await network(request,adapter,accounts.has(key)?await digest(key):null)
   res.writeHead(result.status,Object.fromEntries(result.headers))
   res.end(await result.text())
  }catch{res.writeHead(400);res.end()}
 })
 server.on('close',()=>sql.close())
 return server
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 process.umask(0o077)
 const e=process.env
 gateway({db:e.PAN_DB||'pan.sqlite',keys:(e.PAN_OWNERS||'').split(','),origin:e.PAN_ORIGIN}).listen(Number(e.PORT||8790),e.BIND||'127.0.0.1')
}
