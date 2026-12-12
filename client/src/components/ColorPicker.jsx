// Paint selector shown right under the 3D car (home and configurator). Native radio buttons, so the
// arrow keys move between paints and screen readers announce name, finish and price. Each model offers only
// the paints that suit it (catalog.js), passed in as `colors`.
import { COLORS } from '../../../shared/catalog.js';
import { useI18n } from '../i18n/index.jsx';

export default function ColorPicker({ value, onChange, colors = COLORS, name = 'color', className = '' }) {
  const { t, money } = useI18n();
  const current = colors.find((c) => c.id === value) ?? colors[0];
  const priceText = (c) => (c.price ? `+${money(c.price)}` : t('common.included'));

  return (
    <fieldset className={`paint-picker ${className}`.trim()}>
      <legend className="paint-legend">
        <span className="muted">{t('configurator.color')}</span>{' '}
        <strong>{t(`colors.${current.id}`)}</strong>
        <span className="muted small"> · {t(`finishes.${current.finish}`)} · {priceText(current)}</span>
      </legend>
      <div className="swatches">
        {colors.map((c) => (
          <label key={c.id} className="swatch" title={t(`colors.${c.id}`)}>
            <input type="radio" name={name} value={c.id} checked={current.id === c.id} onChange={() => onChange(c.id)} />
            <span className="swatch-dot" data-color={c.id} aria-hidden="true" />
            <span className="sr-only">{t(`colors.${c.id}`)}, {t(`finishes.${c.finish}`)}, {priceText(c)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
