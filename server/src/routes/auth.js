// Authentication: register, login, logout, current user and password change.
import express from 'express';
import { publicUser, ServiceError } from '../../../shared/service.js';
import { hashPassword, verifyPassword, needsRehash, burnPasswordCheck, newSessionToken, hashToken } from '../security.js';
import { handle } from '../http.js';

export const SESSION_COOKIE = 'as_session';

export function authRouter({ db, service, limiter, registerLimiter, config }) {
  const router = express.Router();
  const insertSession = db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)');
  const deleteSession = db.prepare('DELETE FROM sessions WHERE token_hash = ?');
  const deleteUserSessions = db.prepare('DELETE FROM sessions WHERE user_id = ?');
  const dropExpired = db.prepare('DELETE FROM sessions WHERE expires_at < ?');

  const secure = (req) => Boolean(config.secureCookies || req.secure);
  const clearCookie = (req, res) => res.clearCookie(SESSION_COOKIE, { path: '/', httpOnly: true, sameSite: 'strict', secure: secure(req) });

  function startSession(req, res, userId) {
    const token = newSessionToken();
    const created = new Date();
    const expires = new Date(created.getTime() + config.sessionDays * 86400000);
    insertSession.run(hashToken(token), userId, created.toISOString(), expires.toISOString());
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true, // page JavaScript cannot read it (an XSS bug could not steal the session)
      sameSite: 'strict', // not sent on requests started by other sites (CSRF)
      secure: secure(req),
      path: '/',
      expires,
    });
  }

  router.post('/register', handle(async (req, res) => {
    const wait = registerLimiter.hit(req.ip || 'unknown');
    if (wait > 0) {
      res.set('Retry-After', String(wait));
      throw new ServiceError(429, 'RATE_LIMITED', 'Too many sign-ups from this address. Try again later.', { retryAfterSeconds: wait });
    }
    const values = service.validateRegistration(req.body);
    const passwordHash = await hashPassword(values.password);
    const user = service.registerUser({ name: values.name, email: values.email, passwordHash });
    if (req.sessionTokenHash) deleteSession.run(req.sessionTokenHash);
    startSession(req, res, user.id);
    res.status(201);
    return { user };
  }));

  router.post('/login', handle(async (req, res) => {
    const { email, password } = service.validateLogin(req.body);
    const ip = req.ip || 'unknown';
    const wait = limiter.check(ip, email);
    if (wait > 0) {
      res.set('Retry-After', String(wait));
      throw new ServiceError(429, 'RATE_LIMITED', 'Too many failed attempts. Try again later.', { retryAfterSeconds: wait });
    }
    const user = service.findUserByEmail(email);
    // Unknown email: spend the same scrypt time anyway, so response times do not reveal which emails exist.
    const ok = user ? await verifyPassword(password, user.passwordHash) : (await burnPasswordCheck(password), false);
    if (!ok) {
      limiter.fail(ip, email);
      throw new ServiceError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }
    limiter.success(ip, email);
    if (needsRehash(user.passwordHash)) service.setPasswordHash(user, await hashPassword(password));
    // No session fixation: any session this browser had is dropped and a brand-new token is issued.
    if (req.sessionTokenHash) deleteSession.run(req.sessionTokenHash);
    dropExpired.run(new Date().toISOString());
    startSession(req, res, user.id);
    return { user: publicUser(user) };
  }));

  router.post('/logout', handle((req, res) => {
    // Logging out ends every session of this user (all devices), as the owner asked.
    if (req.user) deleteUserSessions.run(req.user.id);
    else if (req.sessionTokenHash) deleteSession.run(req.sessionTokenHash);
    clearCookie(req, res);
    return { ok: true };
  }));

  // Used once when the app starts: "who am I, if anyone?" answers 200 with user: null instead of a 401,
  // so a logged-out visitor does not get an error in the browser console. /me keeps the strict 401.
  router.get('/session', handle((req) => ({ user: req.user ? publicUser(req.user) : null })));

  router.get('/me', handle((req) => {
    if (!req.user) throw new ServiceError(401, 'UNAUTHENTICATED', 'You need to log in.');
    return { user: publicUser(req.user) };
  }));

  router.post('/me/password', handle(async (req, res) => {
    const values = service.validatePasswordChange(req.user, req.body);
    // Same limit as login, keyed by the account (not the IP): someone holding a session (an unlocked
    // computer, a stolen cookie) cannot use this route to guess the current password without limit.
    const who = `user:${req.user.id}`;
    const wait = limiter.check(who, 'password-change');
    if (wait > 0) {
      res.set('Retry-After', String(wait));
      throw new ServiceError(429, 'RATE_LIMITED', 'Too many failed attempts. Try again later.', { retryAfterSeconds: wait });
    }
    const ok = await verifyPassword(values.currentPassword, req.user.passwordHash);
    if (!ok) throw new ServiceError(400, 'VALIDATION_ERROR', 'The current password is incorrect.', { fields: { currentPassword: 'WRONG_PASSWORD' } });
    limiter.success(who, 'password-change');
    service.setPasswordHash(req.user, await hashPassword(values.newPassword));
    // Every device using the old password is logged out, this one included; this browser gets a fresh token.
    deleteUserSessions.run(req.user.id);
    startSession(req, res, req.user.id);
    return { ok: true };
  }));

  return router;
}
