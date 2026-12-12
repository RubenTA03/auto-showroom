// The application logic ("service layer"), shared by the server and the browser demo.
//
// It never touches SQL or localStorage directly: it talks to a *repository* object. The server passes a
// SQLite repository, the demo passes a localStorage one. Every method receives the `actor` (the logged-in
// user, or null) and checks permissions itself, so the rules cannot be skipped by calling the API directly.
//
// Repository contract (all synchronous):
//   transaction(fn)
//   userById(id) userByEmail(email) insertUser(u) updateUser(id, patch) listUsers()
//   orderById(id) orderByNumber(number) insertOrder(o) updateOrder(id, patch)
//   listOrders({ userId?, sort })      sort is one of ORDER_SORTS (whitelisted)
//   insertEvent(e) eventsForOrder(orderId)

import * as v from './validate.js';
import { validateConfiguration, priceConfiguration } from './pricing.js';
import { dealershipById, DEALERSHIPS } from './catalog.js';
import { computeTracking, newClock, SPEEDS, STATUSES } from './tracking.js';
import { applyAction, availableActions, isOpen, ADMIN_ACTIONS } from './orderState.js';

export const MAX_OPEN_ORDERS = 3;
export const ORDER_SORTS = ['newest', 'oldest', 'price_desc', 'price_asc'];

export class ServiceError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ServiceError';
    this.status = status;
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

const fail = {
  validation: (fields, message = 'Some fields are not valid.') => new ServiceError(400, 'VALIDATION_ERROR', message, { fields }),
  auth: () => new ServiceError(401, 'UNAUTHENTICATED', 'You need to log in.'),
  forbidden: (message = 'You do not have permission to do this.') => new ServiceError(403, 'FORBIDDEN', message),
  notFound: (what = 'Item') => new ServiceError(404, 'NOT_FOUND', `${what} not found.`),
  conflict: (code, message) => new ServiceError(409, code, message),
};

/** The user object that is safe to send to a browser (never includes the password hash). */
export function publicUser(u) {
  if (!u) return null;
  return { id: u.id, name: u.name, email: u.email, role: u.role, createdAt: u.createdAt };
}

const ACTION_MESSAGES = {
  TOO_LATE_TO_CANCEL: 'The car has already left the workshop and can no longer be cancelled.',
  ALREADY_CANCELLED: 'This order is already cancelled.',
  ORDER_CLOSED: 'This order is already finished.',
  ORDER_HELD: 'This order is on hold. Resume it first.',
  NOT_HELD: 'This order is not on hold.',
  UNKNOWN_ACTION: 'Unknown action.',
};

/**
 * @param repo  repository (see contract above)
 * @param now   clock function (tests pass a fixed or moving clock)
 * @param newOrderNumber  returns a random, hard-to-guess order number like "ALT-7KQ2M9"
 */
export function createService({ repo, now = () => new Date(), newOrderNumber }) {
  const clock = () => new Date(now());

  function requireUser(actor) {
    if (!actor) throw fail.auth();
    return actor;
  }
  function requireAdmin(actor) {
    requireUser(actor);
    if (actor.role !== 'admin') throw fail.forbidden('Only administrators can do this.');
    return actor;
  }
  function body(input) {
    if (!v.isPlainObject(input)) throw fail.validation({ body: 'INVALID_TYPE' }, 'The request body must be a JSON object.');
    return input;
  }
  function idParam(value) {
    const r = v.integer(value, { min: 1, max: Number.MAX_SAFE_INTEGER, required: true });
    if (r.error) throw fail.notFound('Order'); // a malformed id is simply "not found"
    return r.value;
  }
  function sortParam(value) {
    const r = v.oneOf(value ?? 'newest', ORDER_SORTS);
    if (r.error) throw fail.validation({ sort: 'INVALID_OPTION' });
    return r.value;
  }

  // ---------- users ----------
  function validateRegistration(input) {
    body(input);
    const r = v.collect({
      name: () => v.text(input.name, { required: true, min: 2, max: 60 }),
      email: () => v.email(input.email),
      password: () => v.password(input.password),
    });
    if (!r.ok) throw fail.validation(r.errors);
    if (repo.userByEmail(r.values.email)) throw fail.validation({ email: 'EMAIL_TAKEN' }, 'This email is already registered.');
    return r.values;
  }

  /** Creates a customer account. The caller hashes the password first (scrypt on the server, PBKDF2 in the demo). */
  function registerUser({ name, email, passwordHash }) {
    return repo.transaction(() => {
      if (repo.userByEmail(email)) throw fail.validation({ email: 'EMAIL_TAKEN' }, 'This email is already registered.');
      // The role is fixed here: whatever the client sends, a new account is always a customer.
      return publicUser(repo.insertUser({ name, email, passwordHash, role: 'customer', createdAt: clock().toISOString() }));
    });
  }

  function validateLogin(input) {
    body(input);
    const r = v.collect({
      email: () => v.email(input.email),
      password: () => v.text(input.password, { required: true, max: 128, trim: false }),
    });
    if (!r.ok) throw fail.validation(r.errors);
    return r.values;
  }

  function validatePasswordChange(actor, input) {
    requireUser(actor);
    body(input);
    const r = v.collect({
      currentPassword: () => v.text(input.currentPassword, { required: true, max: 128, trim: false }),
      newPassword: () => v.password(input.newPassword),
    });
    if (!r.ok) throw fail.validation(r.errors);
    if (r.values.currentPassword === r.values.newPassword) throw fail.validation({ newPassword: 'SAME_PASSWORD' });
    return r.values;
  }

  const findUserByEmail = (email) => repo.userByEmail(email);
  const setPasswordHash = (user, passwordHash) => repo.transaction(() => repo.updateUser(user.id, { passwordHash }));

  // ---------- orders ----------
  function view(order, { withEvents = false, withOwner = false } = {}) {
    const tracking = computeTracking(order, clock());
    const out = {
      id: order.id,
      number: order.number,
      modelId: order.modelId,
      config: order.config,
      price: order.price,
      total: order.total,
      dealershipId: order.dealershipId,
      speed: order.speed,
      createdAt: order.createdAt,
      cancelledAt: order.cancelledAt ?? null,
      status: tracking.status,
      tracking,
      actions: availableActions(tracking),
    };
    if (withOwner) {
      const owner = repo.userById(order.userId);
      out.owner = owner ? { id: owner.id, name: owner.name, email: owner.email } : null;
    }
    if (withEvents) out.events = repo.eventsForOrder(order.id).map(({ id, at, type, actorRole, details }) => ({ id, at, type, actorRole, details }));
    return out;
  }

  /** Loads an order the actor may see. Someone else's order answers 404, exactly like a missing one. */
  function visibleOrder(actor, id) {
    requireUser(actor);
    const order = repo.orderById(idParam(id));
    if (!order || (order.userId !== actor.id && actor.role !== 'admin')) throw fail.notFound('Order');
    return order;
  }

  function quote(input) {
    const r = validateConfiguration(body(input));
    if (!r.ok) throw fail.validation(r.errors);
    return { config: r.value, ...priceConfiguration(r.value) };
  }

  function createOrder(actor, input) {
    requireUser(actor);
    body(input);
    const conf = validateConfiguration(input);
    const errors = conf.ok ? {} : { ...conf.errors };
    if (!dealershipById(input.dealershipId)) errors.dealershipId = input.dealershipId === undefined ? 'REQUIRED' : 'INVALID_OPTION';
    const speed = input.speed === undefined ? 'fast' : input.speed;
    if (!Object.hasOwn(SPEEDS, speed)) errors.speed = 'INVALID_OPTION';
    if (input.acceptSimulation !== true) errors.acceptSimulation = 'REQUIRED';
    if (Object.keys(errors).length) throw fail.validation(errors);

    // Only the fields picked above are stored. Price, status, owner and number are decided here,
    // never taken from the request (no mass assignment).
    const { lines, total } = priceConfiguration(conf.value);
    return repo.transaction(() => {
      const open = repo.listOrders({ userId: actor.id, sort: 'newest' }).filter((o) => isOpen(computeTracking(o, clock())));
      if (open.length >= MAX_OPEN_ORDERS) {
        throw new ServiceError(409, 'ORDER_LIMIT', `You can have at most ${MAX_OPEN_ORDERS} open orders.`, { limit: MAX_OPEN_ORDERS });
      }
      let number = newOrderNumber();
      for (let i = 0; i < 5 && repo.orderByNumber(number); i += 1) number = newOrderNumber();
      const t = clock();
      const order = repo.insertOrder({
        number,
        userId: actor.id,
        modelId: conf.value.modelId,
        config: conf.value,
        price: lines,
        total,
        dealershipId: input.dealershipId,
        speed,
        createdAt: t.toISOString(),
        cancelledAt: null,
        ...newClock(t),
      });
      repo.insertEvent({ orderId: order.id, at: t.toISOString(), type: 'created', actorRole: 'customer', details: { total, dealershipId: input.dealershipId } });
      return view(order, { withEvents: true });
    });
  }

  function listMyOrders(actor, query = {}) {
    requireUser(actor);
    return repo.listOrders({ userId: actor.id, sort: sortParam(query.sort) }).map((o) => view(o));
  }

  function getOrder(actor, id) {
    return view(visibleOrder(actor, id), { withEvents: true, withOwner: actor.role === 'admin' });
  }

  function getTracking(actor, id) {
    const order = visibleOrder(actor, id);
    const tracking = computeTracking(order, clock());
    return { id: order.id, status: tracking.status, tracking, actions: availableActions(tracking) };
  }

  function runAction(actor, order, action, role) {
    return repo.transaction(() => {
      const fresh = repo.orderById(order.id);
      const t = clock();
      const r = applyAction(fresh, action, t);
      if (r.error) throw fail.conflict(r.error, ACTION_MESSAGES[r.error] ?? 'Not allowed now.');
      const updated = repo.updateOrder(fresh.id, r.patch);
      repo.insertEvent({ orderId: fresh.id, at: t.toISOString(), type: action, actorRole: role, details: { from: r.from, to: r.to } });
      return view(updated, { withEvents: true, withOwner: role === 'admin' });
    });
  }

  function cancelOrder(actor, id) {
    const order = visibleOrder(actor, id);
    return runAction(actor, order, 'cancel', actor.role === 'admin' ? 'admin' : 'customer');
  }

  function adminListOrders(actor, query = {}) {
    requireAdmin(actor);
    const sort = sortParam(query.sort);
    let status;
    if (query.status !== undefined && query.status !== '') {
      const r = v.oneOf(query.status, [...STATUSES, 'cancelled', 'open']);
      if (r.error) throw fail.validation({ status: 'INVALID_OPTION' });
      status = r.value;
    }
    return repo.listOrders({ sort })
      .map((o) => view(o, { withOwner: true }))
      .filter((o) => !status || (status === 'open' ? isOpen(o.tracking) : o.status === status));
  }

  function adminAction(actor, id, action) {
    requireAdmin(actor);
    if (!ADMIN_ACTIONS.includes(action)) throw fail.notFound('Action');
    return runAction(actor, visibleOrder(actor, id), action, 'admin');
  }

  return {
    validateRegistration, registerUser, validateLogin, validatePasswordChange, findUserByEmail, setPasswordHash,
    quote, createOrder, listMyOrders, getOrder, getTracking, cancelOrder, adminListOrders, adminAction,
    catalogDealerships: () => DEALERSHIPS,
  };
}
