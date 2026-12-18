import { useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { controlKeys, defaults, type Preferences } from './preferences'
import { lang, t } from './i18n'
import { platform } from './platform'
import { dfIcon, type DfIconName } from './ui/dfIcons'

/**
 * Settings (Driftfizz V4, UI_ART_006): cream panel, a category column that
 * jumps to each group, red ribbon headings and the shared arcade controls
 * (UI23–UI27). Every control is the existing preference with its existing
 * effect; nothing here is new game logic. `element` is the panel sheet.
 */
export function settingsPanel(
  element: HTMLElement,
  prefs: Preferences,
  onChange: (p: Preferences) => boolean,
  onBack: () => void,
) {
  const root = createRoot(element)
  const en = (key: string) => (lang() === 'en' ? null : <small className="df-en">{key.toUpperCase()}</small>)
  const Icon = ({ name }: { name: DfIconName }) => <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: dfIcon(name) }} />
  function Group({ id, title, children }: { id: string; title: string; children: ReactNode }) {
    return (
      <fieldset className="df-setgroup" id={'df-set-' + id}>
        <legend>
          <span className="df-ribbon">
            {t(title)}
            {lang() === 'en' ? null : <span className="df-en">{title}</span>}
          </span>
        </legend>
        <div className="df-setrows">{children}</div>
      </fieldset>
    )
  }
  function Select(props: {
    label: string
    value: string
    disabled?: boolean
    options: [string, string][]
    onPick: (v: string) => void
  }) {
    return (
      <label className="df-setrow">
        <span>{t(props.label)}</span>
        <span className="df-select">
          <select aria-label={t(props.label)} value={props.value} disabled={props.disabled} onChange={(e) => props.onPick(e.target.value)}>
            {props.options.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </span>
      </label>
    )
  }
  function Check(props: { label: string; checked: boolean; onToggle: (v: boolean) => void }) {
    return (
      <label className="df-check df-setrow">
        <input type="checkbox" checked={props.checked} onChange={(e) => props.onToggle(e.target.checked)} />
        {t(props.label)}
      </label>
    )
  }
  function Settings() {
    const [state, setState] = useState({ ...prefs }),
      [saved, setSaved] = useState(true),
      [active, setActive] = useState('graphics'),
      list = useRef<HTMLDivElement>(null)
    function apply(p: Preferences) {
      setState(p)
      setSaved(onChange(p))
    }
    const jump = (id: string) => {
      setActive(id)
      const target = element.querySelector<HTMLElement>('#df-set-' + id)
      const box = list.current
      if (target && box) {
        // Phone portrait: the groups do not scroll on their own, the page does.
        if (box.scrollHeight > box.clientHeight + 1) box.scrollTo({ top: target.offsetTop - box.offsetTop - 18, behavior: 'smooth' })
        else target.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
      target?.querySelector<HTMLElement>('select, input, button')?.focus({ preventScroll: true })
    }
    // "Controls" is also the how-to-play page's name (操作說明); here it is
    // a settings group, so it gets its own short label.
    const name = (label: string) => t(label === 'Controls' && lang() !== 'en' ? 'Control settings' : label)
    const categories: [string, string, DfIconName][] = [
      ['graphics', 'Graphics', 'monitor'],
      ['interface', 'Interface', 'grid4'],
      ['audio', 'Audio', 'sound'],
      ['controls', 'Controls', 'gamepad'],
      ['language', 'Language', 'globe'],
    ]
    return (
      <>
        <h2 className="df-title">
          {t('Settings')}
          {lang() === 'en' ? null : <small>· SETTINGS ·</small>}
        </h2>
        <nav className="df-catnav" aria-label={t('Settings')}>
          {categories.map(([id, label, glyph]) => (
            <button
              key={id}
              type="button"
              className="df-navbtn"
              aria-current={active === id ? 'page' : undefined}
              aria-label={name(label)}
              onClick={() => jump(id)}
            >
              <Icon name={glyph} />
              <span className="df-label">
                <b>{name(label)}</b>
                {en(label)}
              </span>
            </button>
          ))}
        </nav>
        <div className="df-setgroups" ref={list}>
          <Group id="graphics" title="Graphics">
            <Select
              label="Pixel resolution"
              value={state.quality}
              options={[
                ['auto', t('Device default')],
                ['low', t('Low')],
                ['standard', t('Standard')],
                ['high', t('High')],
              ]}
              onPick={(v) => apply({ ...state, quality: v as Preferences['quality'] })}
            />
            <Check label="Driving effects" checked={state.effects} onToggle={(v) => apply({ ...state, effects: v })} />
            <Check label="Ink outlines" checked={state.outlines} onToggle={(v) => apply({ ...state, outlines: v })} />
            <Check label="Comic art style" checked={state.comic} onToggle={(v) => apply({ ...state, comic: v })} />
            <Check label="Pixel picture" checked={state.pixel} onToggle={(v) => apply({ ...state, pixel: v })} />
          </Group>
          <Group id="interface" title="Interface">
            <Select
              label="Menu size"
              value={state.uiScale}
              options={[
                ['auto', t('Automatic')],
                ['small', t('Small')],
                ['compact', t('Compact')],
                ['standard', t('Standard')],
                ['large', t('Large')],
              ]}
              onPick={(v) => apply({ ...state, uiScale: v as Preferences['uiScale'] })}
            />
            <Select
              label="Race HUD size"
              value={state.hudScale}
              options={[
                ['auto', t('Automatic')],
                ['small', t('Small')],
                ['standard', t('Standard')],
                ['large', t('Large')],
              ]}
              onPick={(v) => apply({ ...state, hudScale: v as Preferences['hudScale'] })}
            />
            <p className="df-note">ⓘ {t('Menu and HUD sizes never change the 3D view, the camera or the driving.')}</p>
          </Group>
          <Group id="audio" title="Audio">
            {(
              [
                ['soundVolume', 'Sound'],
                ['musicVolume', 'Music'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="df-slider df-setrow">
                <span>{t(label)}</span>
                <input
                  type="range"
                  aria-label={t(label)}
                  min={0}
                  max={1}
                  step={0.05}
                  value={state[key]}
                  style={{ ['--pct' as string]: state[key] * 100 + '%' }}
                  onChange={(e) => apply({ ...state, [key]: Number(e.target.value) })}
                />
                <output>{Math.round(state[key] * 100)}%</output>
              </label>
            ))}
          </Group>
          <Group id="controls" title="Controls">
            <Select
              label="Throttle"
              value={state.autoThrottle ? 'auto' : 'manual'}
              options={[
                ['auto', t('Auto accelerate')],
                ['manual', t('Manual throttle')],
              ]}
              onPick={(v) => apply({ ...state, autoThrottle: v === 'auto' })}
            />
            <Select
              label="Touch steering"
              value={state.touchSteer}
              options={[
                ['joystick', t('Analog stick')],
                ['buttons', t('Arrow buttons')],
              ]}
              onPick={(v) => apply({ ...state, touchSteer: v as Preferences['touchSteer'] })}
            />
            <Select
              label="Stick type"
              value={state.stickType}
              disabled={state.touchSteer !== 'joystick'}
              options={[
                ['floating', t('Floating')],
                ['fixed', t('Fixed')],
              ]}
              onPick={(v) => apply({ ...state, stickType: v as Preferences['stickType'] })}
            />
            {(
              [
                ['steerSensitivity', 'Steering sensitivity', 0.6, 1.6, 0.05],
                ['touchScale', 'Control size', 0.8, 1.3, 0.05],
                ['touchOpacity', 'Control opacity', 0.35, 1, 0.05],
              ] as const
            ).map(([key, label, min, max, step]) => (
              <label key={key} className="df-slider df-setrow">
                <span>{t(label)}</span>
                <input
                  type="range"
                  aria-label={t(label)}
                  min={min}
                  max={max}
                  step={step}
                  value={state[key]}
                  style={{ ['--pct' as string]: ((state[key] - min) / (max - min)) * 100 + '%' }}
                  onChange={(e) => apply({ ...state, [key]: Number(e.target.value) })}
                />
                <output>{Math.round(state[key] * 100)}%</output>
              </label>
            ))}
            <Check label="High-speed steering assist" checked={state.steerAssist} onToggle={(v) => apply({ ...state, steerAssist: v })} />
            <Check label="Corner guide" checked={state.cornerGuide} onToggle={(v) => apply({ ...state, cornerGuide: v })} />
            <button
              type="button"
              className="df-btn df-btn--cream df-setrow"
              onClick={() => apply({ ...state, ...Object.fromEntries(controlKeys.map((k) => [k, defaults[k]])) })}
            >
              {t('Reset controls')}
            </button>
            <button
              type="button"
              className="df-btn df-btn--cream df-setrow"
              onClick={() => {
                if (window.confirm(t('Erase all saved progress and settings? This cannot be undone.'))) {
                  platform.clearSave()
                  location.reload()
                }
              }}
            >
              {t('Erase save data')}
            </button>
          </Group>
          <Group id="language" title="Language">
            <Select
              label="Language"
              value={state.language}
              options={[
                ['auto', t('Automatic')],
                ['en', 'English'],
                ['zh-TW', '繁體中文'],
              ]}
              onPick={(v) => apply({ ...state, language: v as Preferences['language'] })}
            />
          </Group>
        </div>
        {!saved && (
          <p className="df-alert" role="alert">
            {t('Storage unavailable. These settings apply for this session.')}
          </p>
        )}
        <footer className="df-footer settings-actions">
          <button type="button" className="df-btn" onClick={onBack}>
            <Icon name="back" />
            {t('Back')}
          </button>
          <button type="button" className="df-btn" onClick={() => apply({ ...defaults })}>
            <Icon name="rotate" />
            {t('Defaults')}
          </button>
        </footer>
      </>
    )
  }
  root.render(<Settings />)
  return () => root.unmount()
}
