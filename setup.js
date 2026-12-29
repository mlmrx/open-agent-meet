import {randomBytes} from 'node:crypto'
import {writeFileSync} from 'node:fs'
const settings=['HOST_KEY','GUEST_KEY','OWNER_KEY'].map(name=>name+'='+randomBytes(32).toString('hex'))
writeFileSync('.env',[...settings,'ORGANIZER_EMAIL=','GUEST_EMAIL=','GOOGLE_ACCESS_TOKEN=',''].join('\n'),{flag:'wx',mode:0o600})
console.log('Created .env. Keep private. Configure both addresses and the organizer access token before booking.')
