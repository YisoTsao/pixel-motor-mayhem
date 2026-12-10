import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { controlKeys, defaults, type Preferences } from './preferences'
import { t } from './i18n'

export function settingsPanel(
  element: HTMLElement,
  prefs: Preferences,
  onChange: (p: Preferences) => boolean,
  onBack: () => void,
) {
  const root = createRoot(element)
  function Settings() {
    const [state, setState] = useState({ ...prefs }),
      [saved, setSaved] = useState(true)
    function apply(p: Preferences) {
      setState(p)
      setSaved(onChange(p))
    }
    return (
      <section className="poster settings">
        <small>{t('MOTORVILLE CLUB OFFICE')}</small>
        <h2>{t('Settings')}</h2>
        <fieldset>
          <legend>{t('Picture')}</legend>
          <label>
            {t('Pixel resolution')}{' '}
            <select
              value={state.quality}
              onChange={(e) =>
                apply({ ...state, quality: e.target.value as Preferences['quality'] })
              }
            >
              <option value="auto">{t('Device default')}</option>
              <option value="low">{t('Low')}</option>
              <option value="standard">{t('Standard')}</option>
              <option value="high">{t('High')}</option>
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={state.effects}
              onChange={(e) => apply({ ...state, effects: e.target.checked })}
            />{' '}
            {t('Driving effects')}
          </label>
          <label>
            <input
              type="checkbox"
              checked={state.outlines}
              onChange={(e) => apply({ ...state, outlines: e.target.checked })}
            />{' '}
            {t('Ink outlines')}
          </label>
          <label>
            <input
              type="checkbox"
              checked={state.comic}
              onChange={(e) => apply({ ...state, comic: e.target.checked })}
            />{' '}
            {t('Comic art style')}
          </label>
          <label>
            <input
              type="checkbox"
              checked={state.pixel}
              onChange={(e) => apply({ ...state, pixel: e.target.checked })}
            />{' '}
            {t('Pixel picture')}
          </label>
        </fieldset>
        <fieldset>
          <legend>{t('Interface')}</legend>
          <label>
            {t('Menu size')}{' '}
            <select
              aria-label="Menu size"
              value={state.uiScale}
              onChange={(e) => apply({ ...state, uiScale: e.target.value as Preferences['uiScale'] })}
            >
              <option value="auto">{t('Automatic')}</option>
              <option value="small">{t('Small')}</option>
              <option value="compact">{t('Compact')}</option>
              <option value="standard">{t('Standard')}</option>
              <option value="large">{t('Large')}</option>
            </select>
          </label>
          <label>
            {t('Race HUD size')}{' '}
            <select
              aria-label="Race HUD size"
              value={state.hudScale}
              onChange={(e) => apply({ ...state, hudScale: e.target.value as Preferences['hudScale'] })}
            >
              <option value="auto">{t('Automatic')}</option>
              <option value="small">{t('Small')}</option>
              <option value="standard">{t('Standard')}</option>
              <option value="large">{t('Large')}</option>
            </select>
          </label>
          <p className="note">{t('Menu and HUD sizes never change the 3D view, the camera or the driving.')}</p>
        </fieldset>
        <fieldset>
          <legend>{t('Language')}</legend>
          <label>
            {t('Language')}{' '}
            <select
              aria-label="Language"
              value={state.language}
              onChange={(e) =>
                apply({ ...state, language: e.target.value as Preferences['language'] })
              }
            >
              <option value="auto">{t('Automatic')}</option>
              <option value="en">English</option>
              <option value="zh-TW">繁體中文</option>
            </select>
          </label>
        </fieldset>
        <fieldset>
          <legend>{t('Audio')}</legend>
          {(['sound', 'music'] as const).map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={state[k]}
                onChange={(e) => apply({ ...state, [k]: e.target.checked })}
              />{' '}
              {t(k === 'sound' ? 'Sound' : 'Club music')}
            </label>
          ))}
        </fieldset>
        <fieldset className="control-settings">
          <legend>{t('Controls')}</legend>
          <label>
            {t('Throttle')}{' '}
            <select
              aria-label={t('Throttle')}
              value={state.autoThrottle ? 'auto' : 'manual'}
              onChange={(e) => apply({ ...state, autoThrottle: e.target.value === 'auto' })}
            >
              <option value="auto">{t('Auto accelerate')}</option>
              <option value="manual">{t('Manual throttle')}</option>
            </select>
          </label>
          <label>
            {t('Touch steering')}{' '}
            <select
              aria-label={t('Touch steering')}
              value={state.touchSteer}
              onChange={(e) => apply({ ...state, touchSteer: e.target.value as Preferences['touchSteer'] })}
            >
              <option value="joystick">{t('Analog stick')}</option>
              <option value="buttons">{t('Arrow buttons')}</option>
            </select>
          </label>
          <label>
            {t('Stick type')}{' '}
            <select
              aria-label={t('Stick type')}
              disabled={state.touchSteer !== 'joystick'}
              value={state.stickType}
              onChange={(e) => apply({ ...state, stickType: e.target.value as Preferences['stickType'] })}
            >
              <option value="floating">{t('Floating')}</option>
              <option value="fixed">{t('Fixed')}</option>
            </select>
          </label>
          {(
            [
              ['steerSensitivity', 'Steering sensitivity', 0.6, 1.6, 0.05],
              ['touchScale', 'Control size', 0.8, 1.3, 0.05],
              ['touchOpacity', 'Control opacity', 0.35, 1, 0.05],
            ] as const
          ).map(([key, label, min, max, step]) => (
            <label key={key} className="range">
              {t(label)}{' '}
              <input
                type="range"
                aria-label={t(label)}
                min={min}
                max={max}
                step={step}
                value={state[key]}
                onChange={(e) => apply({ ...state, [key]: Number(e.target.value) })}
              />
              <output>{Math.round(state[key] * 100)}%</output>
            </label>
          ))}
          <label>
            <input
              type="checkbox"
              checked={state.steerAssist}
              onChange={(e) => apply({ ...state, steerAssist: e.target.checked })}
            />{' '}
            {t('High-speed steering assist')}
          </label>
          <button
            type="button"
            onClick={() => apply({ ...state, ...Object.fromEntries(controlKeys.map((k) => [k, defaults[k]])) })}
          >
            {t('Reset controls')}
          </button>
        </fieldset>
        {!saved && <p role="alert">{t('Storage unavailable. These settings apply for this session.')}</p>}
        <footer className="settings-actions">
          <button className="primary" onClick={onBack}>
            {t('Back')}
          </button>
          <button onClick={() => apply({ ...defaults })}>{t('Defaults')}</button>
        </footer>
      </section>
    )
  }
  root.render(<Settings />)
  return () => root.unmount()
}
