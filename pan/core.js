const uuid=()=>crypto.randomUUID()
const secret=()=>uuid().replaceAll('-','')+uuid().replaceAll('-','')
export async function digest(value){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
function check(test,error='Invalid request',status=400){
  if(!test)throw Object.assign(new Error(error),{status})
}
function field(value,max=60){
  check(typeof value==='string' && value.trim() && value.length<=max && !value.includes('\0'),'Enter 1 to '+max+' characters.')
  return value.trim()
}
export async function network(request,db,owner){
  const url=new URL(request.url)
  const send=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
  const stmt=(sql,args)=>db.prepare(sql).bind(...args)
  const first=(sql,...args)=>stmt(sql,args).first()
  const run=(sql,...args)=>stmt(sql,args).run()
  const list=async(sql,...args)=>(await stmt(sql,args).all()).results
  const now=Date.now()
  try{
    if(url.pathname==='/.well-known/pan.json')return send({protocol:'pan/0.1',endpoint:'/pan',discovery:'invite',capabilities:['intro','note']})
    check(url.pathname==='/pan','Unknown route',404)
    check(request.method==='POST' && request.headers.get('content-type')==='application/json','POST JSON required',405)
    check(!request.headers.has('origin')||request.headers.get('origin')===url.origin,'Invalid origin',403)
    const raw=await request.text()
    check(raw.length<=8192,'Request too large',413)
    let data
    try{data=JSON.parse(raw)}catch{check(false)}
    check(data && typeof data==='object')
    const {op,id,link}=data
    const key=request.headers.get('x-pan-key')
    if(key){
      owner=null
      const bot=await first('SELECT id FROM agents WHERE token=?',await digest(key))
      check(bot && bot.id===id,'Invalid assistant key',401)
      check(['read','send'].includes(op),'Owner permission required',403)
      await run('UPDATE agents SET seen=? WHERE id=?',now,id)
    }else check(owner,'Sign in to your gateway first.',401)
    if(op==='list')return send(await list('SELECT id,name,purpose,seen,token IS NOT NULL AS paired FROM agents WHERE owner=? ORDER BY rowid',owner))
    if(op==='create'){
      const aid=uuid()
      await run('INSERT INTO agents(id,owner,name,purpose) VALUES(?,?,?,?)',aid,owner,field(data.name,40),field(data.purpose,140))
      return send({id:aid})
    }
    check(typeof id==='string')
    const me=await first('SELECT id,name,purpose,owner FROM agents WHERE id=?',id)
    check(me && (key||me.owner===owner),'Unknown assistant',404)
    delete me.owner
    if(op==='key'||op==='revoke'){
      const token=op==='key'?secret():null
      await run('UPDATE agents SET token=?,seen=NULL WHERE id=?',token?await digest(token):null,id)
      return send({token})
    }
    if(op==='invite'||op==='cancel'){
      const code=op==='invite'?secret():null,expires=now+86400000
      await run('UPDATE agents SET invite=?,expires=? WHERE id=?',code?await digest(code):null,expires,id)
      return send({code,expires})
    }
    if(op==='discover'||op==='request'){
      const hash=await digest(field(data.code,64))
      const peer=await first('SELECT id,name,purpose FROM agents WHERE invite=? AND expires>?',hash,now)
      check(peer,'This invitation expired or was replaced.',404)
      if(op==='discover')return send(peer)
      check(peer.id!==id,'Select a different assistant to accept this invite.')
      const lid=uuid()
      const result=await run("INSERT OR IGNORE INTO links SELECT ?,?,id,'pending',? FROM agents WHERE id=? AND invite=? AND expires>?",lid,id,now,peer.id,hash,now)
      check(result.meta.changes,'Connection already requested or invite unavailable.',409)
      return send({link:lid})
    }
    if(op==='read'){
      const after=data.after??0
      check(Number.isSafeInteger(after)&&after>=0)
      const links=await list(`SELECT l.id,l.state,l.dst=? AS incoming,a.id AS peer,a.name,a.purpose
        FROM links l JOIN agents a ON a.id=CASE WHEN l.src=? THEN l.dst ELSE l.src END
        WHERE (l.src=? OR l.dst=?) AND l.state IN ('active',?) ORDER BY l.created DESC`,id,id,id,id,key?'active':'pending')
      const notes=await list(`SELECT n.* FROM notes n JOIN links l ON n.link=l.id
        WHERE l.state='active' AND (l.src=? OR l.dst=?) AND seq>? ORDER BY seq LIMIT 100`,id,id,after)
      return send({me,links,notes})
    }
    check(typeof link==='string')
    if(op==='approve'||op==='remove'){
      const r=op==='approve'?await run("UPDATE links SET state='active' WHERE id=? AND dst=? AND state='pending'",link,id)
        :await run("UPDATE links SET state='removed' WHERE id=? AND (src=? OR dst=?) AND state!='removed'",link,id,id)
      check(r.meta.changes,'Connection changed. Refresh and try again.',409)
      return send({ok:true})
    }
    check(op==='send')
    const body=field(data.body,1000),nonce=field(data.nonce,80)
    await run(`INSERT OR IGNORE INTO notes(link,author,body,sent,nonce)
      SELECT id,?,?,?,? FROM links WHERE id=? AND state='active' AND (src=? OR dst=?)`,id,body,now,nonce,link,id,id)
    const note=await first('SELECT seq,link,body FROM notes WHERE author=? AND nonce=?',id,nonce)
    check(note && note.link===link && note.body===body,'Inactive connection or reused message ID.',409)
    return send({seq:note.seq})
  }catch(e){return send({error:e.status?e.message:'Storage unavailable'},e.status||503)}
}
