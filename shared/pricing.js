// Price calculation for a car configuration. Pure functions: the server uses them to recompute the
// price of every order (the browser's number is never trusted) and the configurator uses them to show it.
import { modelById, colorById, wheelsById, interiorById, extraById, extrasForModel } from './catalog.js';

export const MAX_EXTRAS = 7;

/**
 * Checks a configuration and returns { ok: true, value } with a clean copy,
 * or { ok: false, errors: { field: CODE } }. Unknown fields are ignored.
 */
export function validateConfiguration(input) {
  const errors = {};
  const src = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const model = typeof src.modelId === 'string' ? modelById(src.modelId) : undefined;
  if (!model) errors.modelId = src.modelId === undefined ? 'REQUIRED' : 'INVALID_OPTION';
  const pick = (field, finder) => {
    const id = src[field];
    if (id === undefined || id === null || id === '') return model ? model.defaults[field] : undefined;
    if (typeof id !== 'string' || !finder(id)) {
      errors[field] = 'INVALID_OPTION';
      return undefined;
    }
    return id;
  };
  // a paint must exist and be offered for this model
  const colorId = pick('colorId', (id) => colorById(id) && (!model || model.colors.includes(id)));
  const wheelsId = pick('wheelsId', wheelsById);
  const interiorId = pick('interiorId', interiorById);
  let extras = [];
  if (src.extras !== undefined && src.extras !== null) {
    if (!Array.isArray(src.extras) || src.extras.length > MAX_EXTRAS) errors.extras = 'INVALID_TYPE';
    else {
      for (const id of src.extras) {
        if (typeof id !== 'string' || !extraById(id)) {
          errors.extras = 'INVALID_OPTION';
          break;
        }
        if (model && !extrasForModel(model.id).some((e) => e.id === id)) {
          errors.extras = 'NOT_AVAILABLE';
          break;
        }
        if (!extras.includes(id)) extras.push(id);
      }
    }
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  // Fixed order, so the same choice always produces the same stored configuration.
  extras = extrasForModel(model.id).map((e) => e.id).filter((id) => extras.includes(id));
  return { ok: true, value: { modelId: model.id, colorId, wheelsId, interiorId, extras } };
}

/**
 * Itemised price of a (valid) configuration: [{ kind, id, amount }] and the total, in whole euros.
 * Throws if the configuration is not valid, so callers always validate first.
 */
export function priceConfiguration(config) {
  const r = validateConfiguration(config);
  if (!r.ok) throw new Error('Invalid configuration');
  const c = r.value;
  const model = modelById(c.modelId);
  const lines = [
    { kind: 'model', id: model.id, amount: model.basePrice },
    { kind: 'color', id: c.colorId, amount: colorById(c.colorId).price },
    { kind: 'wheels', id: c.wheelsId, amount: wheelsById(c.wheelsId).price },
    { kind: 'interior', id: c.interiorId, amount: interiorById(c.interiorId).price },
    ...c.extras.map((id) => ({ kind: 'extra', id, amount: extraById(id).price })),
  ];
  const total = lines.reduce((sum, l) => sum + l.amount, 0);
  return { lines, total };
}

/** Lowest price of a model (base price with the default, cheapest choices). */
export function fromPrice(modelId) {
  return modelById(modelId).basePrice;
}
