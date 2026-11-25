import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
export function launchGameBrowser(){
 const mac='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
 const args=['--autoplay-policy=no-user-gesture-required']
 if(process.env.PMM_RENDERER==='software')args.push('--use-angle=swiftshader','--enable-unsafe-swiftshader')
 return chromium.launch({executablePath:process.env.CHROME_BIN||(existsSync(mac)?mac:undefined),args})
}
