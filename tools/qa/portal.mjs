// A stand-in for the CrazyGames page around the game: answers the messages the
// real SDK (v3.8.4) sends to its host, for a guest, a signed-in player or a
// submission without the Data Module option. It is not the real Preview.
export const portalPage = (game) => `<!doctype html><meta charset="utf-8"><title>portal</title>
<style>body{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe id="g" name="game-frame" allow="autoplay"></iframe><script>
const q = new URLSearchParams(location.search), kind = q.get('kind')
const user = kind === 'user' ? { username: 'QA.Player', profilePictureUrl: '' } : null
window.portalLog = []
addEventListener('message', (e) => {
  const m = e.data
  if (!m || !m.type) return
  portalLog.push(m.type + (m.data && m.data.action ? ':' + m.data.action : ''))
  const say = (type, data) => e.source.postMessage({ type, data, messageTarget: 'sdk' }, '*')
  if (m.type === 'checkCrazyGamesGF') say('crazyGamesGFConfirmation')
  if (m.type === 'init-js-sdk') {
    say('initialized', {
      gameId: 'driftfizz-qa', gameLink: 'https://www.crazygames.com/game/driftfizz', rafvertizingUrl: '', userAccountAvailable: true,
      dataModule: { isEnabled: kind !== 'disabled' }, hasInGameBanner: false, clientInfo: {}, configCatValues: {}, useFailModule: false,
      systemInfo: { countryCode: 'US', locale: 'en-US', device: { type: 'desktop' }, os: { name: 'Windows', version: '11' }, browser: { name: 'Chrome', version: '140' }, applicationType: 'web' },
      disableChat: false, muteAudio: q.has('mute'),
    })
    say('initialUserSet', { user })
  }
  if (m.type === 'requestSdkGameDataNew') {
    const saved = localStorage.getItem('portal.cloud')
    say('sdkGameDataResponseNew', saved ? { status: 'loaded', hasData: true, data: JSON.parse(saved) } : { status: 'loaded', hasData: false })
  }
  if (m.type === 'saveSdkGameData') localStorage.setItem('portal.cloud', m.data.jsonData)
})
// The page's own mute button, as the SDK hears it.
window.setMute = (muteAudio) => document.getElementById('g').contentWindow.postMessage({ type: 'audioChanged', muteAudio, messageTarget: 'sdk' }, '*')
document.getElementById('g').src = ${JSON.stringify(game)} + (q.get('q') || '')
</script>`
