// The exploded view of the hero's drivetrain: an illustrative schematic of the Volkswagen XL Sport's 90° V-twin
// and transmission, drawn in code (schematic.js). Opening it probes WebGL: with a real GPU the live stage (a lazy
// chunk with three.js) is shown; with no WebGL, a software renderer or a lost context, a still picture of the same
// schematic stays and the list of parts keeps working. The honesty line and the source of the figures are always
// on screen.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { HERO } from '../../../shared/catalog.js';
import { useI18n } from '../i18n/index.jsx';
import { SpecList } from '../components/specs.jsx';
import { PART_IDS } from './parts.js';

const DespieceStage = lazy(() => import('./DespieceStage.jsx'));
const STEPS = [['assembled', 0], ['half', 0.5], ['apart', 1]];
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export default function DespieceSection() {
  const { t, lang } = useI18n();
  const [mode, setMode] = useState('probing'); // probing | loading | live | nowebgl | lost
  const [explode, setExplode] = useState(0);
  const [running, setRunning] = useState(false);
  const [selected, setSelected] = useState(null);
  const [resetKey, setResetKey] = useState(0);
  const [still] = useState(reducedMotion);
  const base = import.meta.env.BASE_URL;
  const live = mode === 'loading' || mode === 'live';
  const labels = useMemo(() => ({
    intermediate: t('despiece.labels.intermediate'),
    dsg: t('despiece.labels.dsg'),
    axle: t('despiece.labels.axle'),
    forward: t('despiece.labels.forward'),
    // the selected part is named on the stage too, with a leader line to it
    ...Object.fromEntries(PART_IDS.map((id) => [`part:${id}`, t(`despiece.names.${id}`)])),
  }), [t, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  // the visitor asked for the exploded view by pressing its button: open the live stage right away if it can run
  useEffect(() => {
    let gone = false;
    import('./schematic.js').then(({ probeWebGL }) => { if (!gone) setMode(probeWebGL() === 'ok' ? 'loading' : 'nowebgl'); }, () => { if (!gone) setMode('nowebgl'); });
    return () => { gone = true; };
  }, []);

  const message = { nowebgl: t('despiece.noWebgl'), lost: t('despiece.lost') }[mode];
  const ready = mode === 'live';

  return (
    <div className="despiece">
      <div className="despiece-main">
        <div className={`despiece-stage${live ? ' is-live' : ''}`}>
          {!live && mode !== 'probing' && (
            <img className="despiece-poster" src={`${base}models/xl-sport-drivetrain.webp`} alt={t('despiece.posterAlt')} width="1600" height="1000" decoding="async" />
          )}
          {live && (
            <Suspense fallback={null}>
              <DespieceStage
                explode={explode}
                running={running}
                selected={selected}
                resetKey={resetKey}
                labels={labels}
                label={t('despiece.stage')}
                onSelect={setSelected}
                onReady={() => setMode('live')}
                onLost={() => setMode('lost')}
              />
            </Suspense>
          )}
          {(mode === 'probing' || mode === 'loading') && <p className="despiece-status small" role="status">{t('despiece.loading')}</p>}
          {message && (
            <div className="despiece-status despiece-message small" role="status">
              <span>{message}</span>
              {mode === 'lost' && <button type="button" className="button button-small button-ghost" onClick={() => setMode('loading')}>{t('despiece.retry')}</button>}
            </div>
          )}
          {ready && (
            <button type="button" className="button button-small button-ghost despiece-reset" onClick={() => setResetKey((k) => k + 1)}>{t('despiece.reset')}</button>
          )}
        </div>
        <p className="despiece-honesty small">{t('despiece.honesty')}</p>
      </div>

      <div className="despiece-side">
        {live && (
          <div className="despiece-controls">
            <label className="despiece-slider">
              <span>{t('despiece.explode')}</span>
              <input
                type="range" min="0" max="100" step="1"
                value={Math.round(explode * 100)}
                aria-valuetext={t('despiece.explodeValue', { pct: Math.round(explode * 100) })}
                onChange={(e) => setExplode(Number(e.target.value) / 100)}
                disabled={!ready}
              />
            </label>
            <div className="segmented despiece-steps" role="group" aria-label={t('despiece.explode')}>
              {STEPS.map(([k, v]) => (
                <button key={k} type="button" aria-pressed={explode === v} onClick={() => setExplode(v)} disabled={!ready}>{t(`despiece.steps.${k}`)}</button>
              ))}
            </div>
            <label className="despiece-toggle">
              <input type="checkbox" checked={running} onChange={(e) => setRunning(e.target.checked)} disabled={!ready || still} />
              <span>{t('despiece.running')}</span>
            </label>
            {still && <p className="muted small despiece-still">{t('despiece.runningOff')}</p>}
          </div>
        )}

        <h3 className="small-title" id="despiece-parts">{t('despiece.parts')}</h3>
        <ul className="despiece-parts" aria-labelledby="despiece-parts">
          {PART_IDS.map((id) => (
            <li key={id}>
              <button type="button" aria-pressed={selected === id} onClick={() => setSelected(selected === id ? null : id)}>
                {t(`despiece.names.${id}`)}
              </button>
            </li>
          ))}
        </ul>
        <div className="despiece-info" aria-live="polite">
          {selected
            ? <><h4>{t(`despiece.names.${selected}`)}</h4><p>{t(`despiece.descs.${selected}`)}</p></>
            : <p className="muted">{t('despiece.none')}</p>}
        </div>

        <div className="despiece-card">
          <h3 className="small-title">{t('despiece.specsTitle')}</h3>
          <SpecList model={HERO} keys={['engine', 'displacement', 'power', 'torque', 'gearbox', 'drive', 'weight', 'topSpeed', 'accel']} />
          <p className="muted small">
            {t('showroom.specsSource')}: <a href={HERO.source.url} target="_blank" rel="noopener noreferrer">{HERO.source.publisher}, “{HERO.source.title}”</a>
          </p>
        </div>
      </div>
    </div>
  );
}
