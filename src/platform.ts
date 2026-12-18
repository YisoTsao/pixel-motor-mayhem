type StorageApi = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'clear'>
/** Keys this game writes: `pmm.*` settings and ghosts, `motorville.*` profile. */
const ownKey = /^(pmm\.|motorville\.)/
interface SDK {
  init(): Promise<void>
  environment: string
  data: StorageApi
  game: {
    loadingStart(): void
    loadingStop(): void
    gameplayStart(): void
    gameplayStop(): void
    settings: { muteAudio: boolean }
  }
  user?: { systemInfo?: { locale?: string; countryCode?: string; device?: { type?: string } } }
  ad: {
    requestAd(
      kind: 'rewarded',
      cb: { adStarted(): void; adFinished(): void; adError(error: unknown): void },
    ): void
  }
}
declare global {
  interface Window {
    CrazyGames?: { SDK: SDK }
  }
}
let sdk: SDK | undefined,
  playing = false
async function loadSdk() {
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://sdk.crazygames.com/crazygames-sdk-v3.js'
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('CrazyGames SDK could not load'))
    document.head.append(script)
  })
  const candidate = window.CrazyGames?.SDK
  if (!candidate) throw new Error('CrazyGames SDK unavailable')
  await candidate.init()
  return candidate
}
export const platform = {
  get storage(): StorageApi {
    return sdk?.data ?? localStorage
  },
  /**
   * Erases this game's saves. With the CrazyGames SDK this uses the Data Module's
   * `clear()`; a plain browser only removes the game's own keys, never the whole origin.
   */
  clearSave() {
    if (sdk) {
      sdk.data.clear()
      return
    }
    for (const key of Object.keys(localStorage)) if (ownKey.test(key)) localStorage.removeItem(key)
  },
  get offersRewards() {
    return Boolean(
      sdk && import.meta.env.VITE_CRAZYGAMES_RELEASE === 'full',
    )
  },
  get muted() {
    return Boolean(sdk?.game.settings.muteAudio) || this.adActive
  },
  adActive: false,
  get crazyGamesBuild() {
    return import.meta.env.MODE === 'crazygames'
  },
  /**
   * Whether to show on-screen driving controls. CrazyGames asks games to use the
   * SDK's device type rather than touch detection; outside the platform we fall
   * back to a coarse pointer. `?touch=1` / `?touch=0` force it for testing.
   */
  get touchControls() {
    const forced = new URLSearchParams(location.search).get('touch')
    if (forced === '1' || forced === '0') return forced === '1'
    const type = sdk?.user?.systemInfo?.device?.type
    if (type) return type === 'mobile' || type === 'tablet'
    return matchMedia('(pointer:coarse)').matches
  },
  /** Two-letter country from CrazyGames, when available. */
  get countryCode() {
    return sdk?.user?.systemInfo?.countryCode
  },
  get locale() {
    return sdk?.user?.systemInfo?.locale
  },
  async init() {
    if (
      !this.crazyGamesBuild &&
      new URLSearchParams(location.search).get('platform') !== 'crazygames'
    )
      return
    let deadline = 0
    try {
      const candidate = await Promise.race([
        loadSdk(),
        new Promise<never>((_, reject) => {
          deadline = window.setTimeout(() => reject(new Error('CrazyGames SDK timed out')), 5000)
        }),
      ])
      if (candidate.environment === 'disabled') return
      candidate.game.loadingStart()
      sdk = candidate
    } catch (error) {
      console.warn('CrazyGames SDK unavailable; continuing with local saves', error)
    } finally {
      clearTimeout(deadline)
    }
  },
  loaded() {
    sdk?.game.loadingStop()
  },
  play(active: boolean) {
    if (active === playing) return
    playing = active
    if (active) sdk?.game.gameplayStart()
    else sdk?.game.gameplayStop()
  },
  reward(): Promise<boolean> {
    if (!sdk || !this.offersRewards || this.adActive) return Promise.resolve(false)
    this.adActive = true
    return new Promise((resolve) => {
      const finish = (value: boolean) => {
        this.adActive = false
        resolve(value)
      }
      try {
        sdk!.ad.requestAd('rewarded', {
          adStarted: () => {},
          adFinished: () => finish(true),
          adError: () => finish(false),
        })
      } catch {
        finish(false)
      }
    })
  },
}
