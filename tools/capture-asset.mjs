import {launchGameBrowser} from './browser.mjs'
const b=await launchGameBrowser()
try {
  const p = await b.newPage({ viewport: { width: 900, height: 600 } })
  p.setDefaultTimeout(120000)
  await p.goto(process.env.ASSET_URL || 'http://127.0.0.1:5184/inspect.html', {
    waitUntil: 'commit',
  })
  for (const name of ['Front', 'Side', 'Rear', 'Top', 'Low', 'Quarter', 'Stack', 'Exploded']) {
    await p.getByRole('button', { name, exact: true }).click()
    await p.screenshot({ path: 'screenshots/v01-' + name.toLowerCase() + '.png' })
  }
  const station=new URL(p.url());station.searchParams.set('asset','station');await p.goto(station.href)
  for(const name of ['Front','Side','Rear','Quarter','Low']){
    await p.getByRole('button',{name,exact:true}).click()
    await p.screenshot({path:'screenshots/station-'+name.toLowerCase()+'.png'})
  }
} finally {
  await b.close()
}
