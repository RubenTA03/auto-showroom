// The order state machine: which actions are allowed in which status, and what each one changes.
// The status itself is derived from the clock (see tracking.js); these rules decide who may change the clock.
//
//   confirmed → in_production → quality_check → in_transit → at_dealership → delivered
//        └──────────── cancel (owner or admin) ───────────┘   (only before "in transit")
//   admin: hold (pause the clock) · resume · advance (jump to the start of the next status)

import { STATUSES, computeTracking, phasePlan, reanchor } from './tracking.js';

export const CANCELLABLE = ['confirmed', 'in_production', 'quality_check'];
export const ADMIN_ACTIONS = ['hold', 'resume', 'advance'];

/** Is the order still open (counts against the per-user limit)? */
export const isOpen = (tracking) => !['delivered', 'cancelled'].includes(tracking.status);

/** The actions available now, for the UI and for the checks below. */
export function availableActions(tracking) {
  const open = isOpen(tracking);
  return {
    cancel: CANCELLABLE.includes(tracking.status),
    hold: open && !tracking.held,
    resume: open && tracking.held,
    advance: open && !tracking.held,
  };
}

/**
 * Applies an action and returns the fields to store, or { error: CODE } if it is not allowed now.
 * Pure: the caller saves the patch and writes the event.
 */
export function applyAction(order, action, now) {
  const tracking = computeTracking(order, now);
  const allowed = availableActions(tracking);
  if (!Object.hasOwn(allowed, action)) return { error: 'UNKNOWN_ACTION' };
  if (!allowed[action]) {
    if (action === 'cancel') return { error: tracking.status === 'cancelled' ? 'ALREADY_CANCELLED' : 'TOO_LATE_TO_CANCEL' };
    if (!isOpen(tracking)) return { error: 'ORDER_CLOSED' };
    return { error: action === 'resume' ? 'NOT_HELD' : 'ORDER_HELD' };
  }
  switch (action) {
    case 'cancel':
      return { patch: { ...reanchor(order, now, { held: true }), cancelledAt: now.toISOString() }, from: tracking.status, to: 'cancelled' };
    case 'hold':
      return { patch: reanchor(order, now, { held: true }), from: tracking.status, to: tracking.status };
    case 'resume':
      return { patch: reanchor(order, now, { held: false }), from: tracking.status, to: tracking.status };
    case 'advance': {
      const { phases } = phasePlan(order.dealershipId);
      const next = phases[tracking.phaseIndex + 1];
      const patch = reanchor(order, now, { held: false, jumpToHours: next.start });
      return { patch, from: tracking.status, to: next.status };
    }
    default:
      return { error: 'UNKNOWN_ACTION' };
  }
}

export { STATUSES };
