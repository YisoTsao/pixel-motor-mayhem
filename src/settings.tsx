import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { defaults, type Preferences } from './preferences'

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
        <small>MOTORVILLE CLUB OFFICE</small>
        <h2>Settings</h2>
        <fieldset>
          <legend>Picture</legend>
          <label>
            Pixel resolution{' '}
            <select
              value={state.quality}
              onChange={(e) =>
                apply({ ...state, quality: e.target.value as Preferences['quality'] })
              }
            >
              <option value="auto">Device default</option>
              <option value="low">Low</option>
              <option value="standard">Standard</option>
              <option value="high">High</option>
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={state.effects}
              onChange={(e) => apply({ ...state, effects: e.target.checked })}
            />{' '}
            Driving effects
          </label>
          <label>
            <input
              type="checkbox"
              checked={state.outlines}
              onChange={(e) => apply({ ...state, outlines: e.target.checked })}
            />{' '}
            Ink outlines
          </label>
        </fieldset>
        <fieldset>
          <legend>Audio</legend>
          {(['sound', 'music'] as const).map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={state[k]}
                onChange={(e) => apply({ ...state, [k]: e.target.checked })}
              />{' '}
              {k === 'sound' ? 'Sound' : 'Club music'}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Controls</legend>
          <label>
            <input
              type="checkbox"
              checked={state.autoThrottle}
              onChange={(e) => apply({ ...state, autoThrottle: e.target.checked })}
            />{' '}
            Touch auto throttle
          </label>
        </fieldset>
        {!saved && <p role="alert">Storage unavailable. These settings apply for this session.</p>}
        <button className="primary" onClick={onBack}>
          Back
        </button>{' '}
        <button onClick={() => apply({ ...defaults })}>Defaults</button>
      </section>
    )
  }
  root.render(<Settings />)
  return () => root.unmount()
}
