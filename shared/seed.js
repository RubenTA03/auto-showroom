// Demo data shared by the server seed and the browser demo. The passwords are PUBLIC (they are in the README):
// the server refuses to start in production while any of these accounts still uses them.
import { priceConfiguration } from './pricing.js';
import { newClock, reanchor, phasePlan, SPEEDS } from './tracking.js';

export const SEED_USERS = [
  { name: 'Admin Altamar', email: 'admin@altamar.example', password: 'Admin1234', role: 'admin' },
  { name: 'Lucía Romero', email: 'lucia@altamar.example', password: 'Demo1234', role: 'customer' },
  { name: 'Marco Vidal', email: 'marco@altamar.example', password: 'Demo1234', role: 'customer' },
];

/**
 * Sample orders relative to `now`: one already delivered, one travelling on the map right now,
 * one in production and one cancelled. `userIndex` points into SEED_USERS.
 */
export function buildSeedOrders(now) {
  const t = now.getTime();
  const make = (userIndex, number, config, dealershipId, ageMs, { advanceTo, cancel } = {}) => {
    const created = new Date(t - ageMs);
    let clock = { ...newClock(created), dealershipId, speed: 'fast' };
    const events = [{ at: created.toISOString(), type: 'created', actorRole: 'customer', details: {} }];
    if (advanceTo !== undefined) {
      // Pretend the order has been running for longer, so it is in transit as soon as the demo opens.
      const at = new Date(t - 1000);
      const start = phasePlan(dealershipId).phases.find((p) => p.status === advanceTo).start;
      clock = { ...clock, ...reanchor(clock, at, { held: false, jumpToHours: start + 2 }) };
      events.push({ at: at.toISOString(), type: 'advance', actorRole: 'admin', details: { to: advanceTo } });
    }
    let cancelledAt = null;
    if (cancel) {
      const at = new Date(t - ageMs + SPEEDS.fast * 10);
      clock = { ...clock, ...reanchor(clock, at, { held: true }) };
      cancelledAt = at.toISOString();
      events.push({ at: cancelledAt, type: 'cancel', actorRole: 'customer', details: {} });
    }
    const { lines, total } = priceConfiguration(config);
    const { dealershipId: _d, speed: _s, ...clockFields } = clock;
    return {
      userIndex, number, modelId: config.modelId, config, price: lines, total, dealershipId, speed: 'fast',
      createdAt: created.toISOString(), cancelledAt, ...clockFields, events,
    };
  };
  return [
    make(1, 'ALT-4QX7MD', { modelId: 'oldsmobile-cutlass-supreme-350', colorId: 'blue', wheelsId: 'original', interiorId: 'original', extras: ['dossier'] }, 'vlc', 3 * 24 * 3600 * 1000),
    make(1, 'ALT-9RK2TB', { modelId: 'bmw-m3-e30', colorId: 'red', wheelsId: 'original', interiorId: 'original', extras: ['detailing', 'transport'] }, 'svq', 60 * 1000, { advanceTo: 'in_transit' }),
    make(2, 'ALT-7HN3WP', { modelId: 'porsche-911-turbo-930', colorId: 'white', wheelsId: 'original', interiorId: 'original', extras: ['warranty'] }, 'bio', 20 * 1000),
    make(2, 'ALT-2MC8VF', { modelId: 'bmw-m3-e30', colorId: 'silver', wheelsId: 'original', interiorId: 'original', extras: ['cover'] }, 'mad', 26 * 3600 * 1000, { cancel: true }),
  ];
}
