const el=id=>document.getElementById(id)
let secret='',latest
const labels={proposed:'Proposed',accepted:'Agreed, awaiting organizer approval',book:'Booking pending verification',booked:'Organizer event verified. Guest RSVP unknown',closed:'Closed without booking. Check availability.'}
async function request(action,start){
  el('error').textContent=''
  try{
    const r=await fetch('/v1/meeting',{method:action?'POST':'GET',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},
      body:action?JSON.stringify({version:latest?.version||0,action,start}):undefined})
    const data=await r.json()
    if(!r.ok)throw Error(data.error)
    if(action)return request()
    el('login').hidden=true
    el('room').hidden=false
    const {role,events}=data
    latest=events.at(-1)
    el('role').textContent=role==='owner'?'Organizer · '+(data.organizer||'unconfigured')+' → '+(data.guest||'unconfigured'):role
    const describe=e=>labels[e.action]+' · '+new Date(e.start).toLocaleString()
    el('status').textContent=latest?describe(latest):'Waiting for the first proposal.'
    el('history').replaceChildren(...events.slice().reverse().map(e=>{
      const li=document.createElement('li');li.textContent='#'+e.version+' '+e.role+' · '+describe(e);return li
    }))
    const state=latest?.action, peer=role!==latest?.role
    el('proposal').hidden=role==='owner'||['book','booked'].includes(state)||(state==='proposed'&&!peer)
    el('actions').replaceChildren()
    function add(label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=fn;el('actions').append(b)}
    if(state==='proposed'&&peer&&role!=='owner')add('Accept time',()=>request('accept'))
    if(['accepted','book'].includes(state)&&role==='owner'&&data.guest&&data.organizer)
      add(state==='book'?'Reconcile and retry':'Book and invite',()=>{
        if(confirm('Create or reconcile a 30-minute Google Calendar event at '+new Date(latest.start).toLocaleString()+' from '+data.organizer+' and invite '+data.guest+'?'))request('book',latest.start)
      })
    if(['accepted','proposed'].includes(state))add('Close request',()=>request('close'))
    add('Refresh',()=>request())
    add('Disconnect',()=>location.reload())
  }catch(e){el('error').textContent=e.message+' Refresh before retrying.'}
}
el('login').onsubmit=e=>{e.preventDefault();secret=el('key').value.trim();el('key').value='';request()}
el('proposal').onsubmit=e=>{e.preventDefault();request('propose',new Date(el('start').value).toISOString().replace('.000Z','Z'))}
