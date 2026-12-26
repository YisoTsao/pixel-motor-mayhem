import { adoptFallback, nameStorage, ownKey, ownStorage, SaveStore, works, type SaveLevel, type StorageApi } from './saveStore'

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
  user?: {
    systemInfo?: { locale?: string; countryCode?: string; device?: { type?: string } }
    getUser?(): Promise<unknown>
    addAuthListener?(listener: (user: unknown) => void): void
  }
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
  playing = false,
  /** The SDK keeps saves on the account, so blocked browser storage does not matter. */
  signedIn = false
const local = ownStorage(() => localStorage),
  session = ownStorage(() => sessionStorage)
const browserLevel = (): SaveLevel => (works(() => local) ? 'kept' : works(() => session) ? 'tab' : 'none')
const store = new SaveStore([
  {
    api: () => {
      if (!sdk) throw new Error('No CrazyGames SDK')
      return sdk.data
    },
    // Guests: the SDK keeps their save in the browser, or in memory when that is blocked.
    level: () => (!sdk ? 'none' : signedIn ? 'kept' : browserLevel()),
  },
  { api: () => local, level: () => 'kept' },
  { api: () => session, level: () => 'tab' },
  { api: () => nameStorage(window), level: () => 'tab' },
])
/** SDK calls are best effort: a throwing SDK must never stop the game loop. */
function quietly(call: () => void) {
  try {
    call()
  } catch (error) {
    console.warn('CrazyGames SDK call failed', error)
  }
}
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
const accountListeners = new Set<() => void>()
/** The player signed in or out: their save may be another one now. */
function accountChanged(user: unknown) {
  signedIn = Boolean(user)
  // The SDK swaps the account's save in after it reports the sign-in.
  for (const wait of [0, 1500, 5000])
    setTimeout(() => {
      if (sdk) for (const listener of accountListeners) listener()
    }, wait)
}
async function connect(candidate: SDK) {
  if (candidate.environment === 'disabled') return
  sdk = candidate
  try {
    // The SDK's localhost mode reports a demo user but keeps saves in the browser.
    signedIn = candidate.environment === 'crazygames' && Boolean(await candidate.user?.getUser?.())
  } catch {
    signedIn = false
  }
  quietly(() => candidate.user?.addAuthListener?.(accountChanged))
  let keys: string[] = []
  try {
    keys = Object.keys(localStorage).filter((key) => ownKey.test(key))
  } catch {
    /* Browser storage is blocked: nothing to move. */
  }
  if (keys.length) adoptFallback(candidate.data, local, keys)
}
export const platform = {
  get storage(): SaveStore {
    return store
  },
  /** Erases this game's saves everywhere they may be. */
  clearSave() {
    store.clear()
  },
  /**
   * Runs when the platform's save differs from the one in play (sign-in,
   * sign-out). The game re-reads its profile then.
   */
  onAccountChange(listener: () => void) {
    accountListeners.add(listener)
  },
  /** The stored value of a key right now, past the session copy. */
  peek(key: string) {
    try {
      return sdk?.data.getItem(key) ?? null
    } catch {
      return null
    }
  },
  get offersRewards() {
    return Boolean(
      sdk && import.meta.env.VITE_CRAZYGAMES_RELEASE === 'full',
    )
  },
  get muted() {
    try {
      return Boolean(sdk?.game.settings.muteAudio) || this.adActive
    } catch {
      return this.adActive
    }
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
    let deadline = 0,
      late = false
    const joining = loadSdk().then(async (candidate) => {
      await connect(candidate)
      if (sdk) quietly(() => sdk!.game.loadingStart())
      if (!late || !sdk) return
      // Play already began without the SDK: catch up on events and saves.
      quietly(() => sdk!.game.loadingStop())
      if (playing) quietly(() => sdk!.game.gameplayStart())
      for (const listener of accountListeners) listener()
    })
    try {
      await Promise.race([
        joining,
        new Promise<never>((_, reject) => {
          deadline = window.setTimeout(() => {
            late = true
            joining.catch(() => {})
            reject(new Error('CrazyGames SDK timed out'))
          }, 5000)
        }),
      ])
    } catch (error) {
      console.warn('CrazyGames SDK unavailable; continuing with local saves', error)
    } finally {
      clearTimeout(deadline)
    }
  },
  loaded() {
    quietly(() => sdk?.game.loadingStop())
  },
  play(active: boolean) {
    if (active === playing) return
    playing = active
    quietly(() => (active ? sdk?.game.gameplayStart() : sdk?.game.gameplayStop()))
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
