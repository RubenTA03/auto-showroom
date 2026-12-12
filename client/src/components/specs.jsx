// Key figures of a model, formatted for the current language. Only figures the catalogue knows for sure are
// shown: a row whose value is missing is left out rather than guessed.
import { useI18n } from '../i18n/index.jsx';

/** The engine in words: the hero has its own description; the catalogue builds it from layout + turbo. */
export function engineText(model, t) {
  const s = model.specs ?? {};
  if (s.engine) return t(`specs.${s.engine}`);
  if (!s.layout) return null;
  const base = t(`specs.layouts.${s.layout}`);
  return s.turbo ? t('specs.turbo', { engine: base }) : base;
}

export function powerText(model, t, num = String) {
  const s = model.specs ?? {};
  if (s.powerKw && s.maxRpm) return t('specs.powerRpmValue', { kw: s.powerKw, ps: s.powerPs, rpm: num(s.maxRpm) });
  if (s.powerKw) return t('specs.powerValue', { kw: s.powerKw, ps: s.powerPs ?? Math.round(s.powerKw * 1.36) });
  if (s.powerPs) return t(s.powerApprox ? 'specs.powerPsApprox' : 'specs.powerPsValue', { ps: s.powerPs });
  if (s.powerHp) return t('specs.powerHpValue', { hp: s.powerHp });
  return null;
}

function rowsFor(model, t, num, keys) {
  const s = model.specs ?? {};
  const engine = engineText(model, t);
  const power = powerText(model, t, num);
  const gearboxKey = { planetary: 'specs.gearboxPlanetary', dsg: 'specs.gearboxDsg' }[s.gearboxKind] ?? 'specs.gearboxValue';
  const all = {
    // a range of years is the production run ("built 1908–1927"), not the year of one car
    year: model.year && [t(model.year.includes('–') ? 'specs.built' : 'specs.year'), model.year],
    engine: engine && [t('specs.engine'), engine],
    fuel: [t('specs.fuel'), t('specs.petrol')],
    displacement: s.displacementCc && [t('specs.displacement'), s.cubicInches
      ? t('specs.displacementCi', { cc: num(s.displacementCc), ci: s.cubicInches })
      : t('specs.displacementValue', { cc: num(s.displacementCc) })],
    power: power && [t('specs.power'), power],
    torque: s.torqueNm && [t('specs.torque'), t('specs.torqueValue', { nm: s.torqueNm })],
    gearbox: s.gearbox && [t('specs.gearbox'), t(gearboxKey, { n: s.gearbox, ratio: num(s.intermediateRatio ?? 0, 2) })],
    drive: s.drive && [t('specs.drive'), s.enginePosition ? t('specs.midRwd') : t(`specs.${s.drive}`)],
    weight: s.weightKg && [t('specs.weight'), t('specs.weightValue', { kg: num(s.weightKg) })],
    topSpeed: s.topSpeedKmh && [t('specs.topSpeed'), t('specs.topSpeedValue', { kmh: num(s.topSpeedKmh) })],
    accel: s.accel0100 && [t('specs.accel'), t('specs.accelValue', { s: num(s.accel0100, 1) })],
    size: s.lengthMm && s.widthMm && [t('specs.size'), t('specs.sizeValue', { l: num(s.lengthMm), w: num(s.widthMm), h: num(s.heightMm) })],
    seats: s.seats && [t('specs.seats'), String(s.seats)],
    length: s.lengthMm && [t('specs.length'), t('specs.lengthValue', { mm: num(s.lengthMm) })],
    wheelbase: s.wheelbaseMm && [t('specs.wheelbase'), t('specs.lengthValue', { mm: num(s.wheelbaseMm) })],
  };
  return keys.map((k) => all[k]).filter(Boolean);
}

function Rows({ rows }) {
  return (
    <dl className="spec-list">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SpecList({ model, keys = ['year', 'engine', 'displacement', 'power', 'gearbox', 'drive', 'seats', 'length', 'wheelbase'] }) {
  const { t, num } = useI18n();
  return <Rows rows={rowsFor(model, t, num, keys)} />;
}
