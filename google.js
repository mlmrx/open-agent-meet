// One organizer, one fixed guest, one deterministic provider ID per proposal.
export async function book({token,organizer,guestEmail},{id,start},retry){
  const base='https://www.googleapis.com/calendar/v3/'
  async function api(path,body,allowed=[]){
    const res=await fetch(base+path,{method:body?'POST':'GET',signal:AbortSignal.timeout(12000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:body?JSON.stringify(body):undefined})
    if(allowed.includes(res.status))return null
    if(!res.ok)throw Error('Calendar: HTTP '+res.status+' (check authorization and retry)')
    return res.json()
  }
  const events='calendars/primary/events'
  const end=new Date(Date.parse(start)+1800000).toISOString()
  const verify=async()=>{
    const result=await api(events+'/'+id,undefined,[404])
    if(!result)return false
    if(result.id!==id||result.status!=='confirmed'||result.organizer?.email!==organizer||
       Date.parse(result.start?.dateTime)!==Date.parse(start)||Date.parse(result.end?.dateTime)!==Date.parse(end)||
       !result.attendees?.some(a=>a.email===guestEmail))throw Error('Calendar: event mismatch, inspect organizer calendar')
    return true
  }
  if(retry && await verify())return 'booked'
  const cal=await api('calendars/primary')
  if(cal.id!==organizer||organizer===guestEmail||!/^\S+@\S+\.\S+$/.test(guestEmail))throw Error('Calendar: verify both addresses')
  if(Date.parse(start)<=Date.now())return 'closed'
  const data=await api('freeBusy',{timeMin:start,timeMax:end,items:[{id:organizer}]})
  const availability=data.calendars?.[organizer]
  if(!Array.isArray(availability?.busy)||availability.errors?.length)throw Error('Calendar: free/busy unavailable')
  if(availability.busy.length){
    if(retry && await verify())return 'booked'
    return 'closed'
  }
  await api(events+'?sendUpdates=all',{id,summary:'Personal agent meeting',start:{dateTime:start},end:{dateTime:end},
    attendees:[{email:guestEmail}]},[409])
  if(!await verify())throw Error('Calendar: waiting for event readback')
  return 'booked'
}
