import {randomBytes} from 'node:crypto'
import {writeFileSync} from 'node:fs'
const count=Number(process.argv[2]||1)
if(!Number.isInteger(count)||count<1||count>100)throw Error('Choose 1 to 100 owners')
writeFileSync('.env.pan','PAN_OWNERS='+Array.from({length:count},()=>randomBytes(32).toString('hex')).join(',')+'\n',{flag:'wx',mode:0o600})
