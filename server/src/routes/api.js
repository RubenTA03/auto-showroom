// Catalogue, quotes, orders, tracking and admin routes. Every route delegates to the shared service,
// which checks the logged-in user and the permissions itself.
import express from 'express';
import { MODELS, COLORS, WHEELS, INTERIORS, EXTRAS, DEALERSHIPS, FACTORY } from '../../../shared/catalog.js';
import { handle } from '../http.js';

export function apiRouter({ service }) {
  const router = express.Router();

  router.get('/catalog', handle(() => ({
    models: MODELS, colors: COLORS, wheels: WHEELS, interiors: INTERIORS, extras: EXTRAS, factory: FACTORY,
    dealerships: DEALERSHIPS.map(({ id, name, city, lat, lng }) => ({ id, name, city, lat, lng })),
  })));

  router.post('/quote', handle((req) => service.quote(req.body)));

  router.get('/orders', handle((req) => ({ items: service.listMyOrders(req.user, { sort: req.query.sort }) })));
  router.post('/orders', handle((req, res) => {
    const order = service.createOrder(req.user, req.body);
    res.status(201);
    return { order };
  }));
  router.get('/orders/:id', handle((req) => ({ order: service.getOrder(req.user, req.params.id) })));
  router.get('/orders/:id/tracking', handle((req) => service.getTracking(req.user, req.params.id)));
  router.post('/orders/:id/cancel', handle((req) => ({ order: service.cancelOrder(req.user, req.params.id) })));

  router.get('/admin/orders', handle((req) => ({ items: service.adminListOrders(req.user, { sort: req.query.sort, status: req.query.status }) })));
  router.post('/admin/orders/:id/:action', handle((req) => ({ order: service.adminAction(req.user, req.params.id, req.params.action) })));

  return router;
}
