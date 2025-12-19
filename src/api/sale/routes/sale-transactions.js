'use strict';

/**
 * Alias routes so the frontend can call /api/sale-transactions while the content-type remains "sale".
 * Keeps the default /api/sales routes provided by createCoreRouter in sale.js.
 */

module.exports = {
  routes: [
    { method: 'GET', path: '/sale-transactions', handler: 'sale.find' },
    { method: 'GET', path: '/sale-transactions/:id', handler: 'sale.findOne' },
    { method: 'POST', path: '/sale-transactions', handler: 'sale.create' },
    { method: 'PUT', path: '/sale-transactions/:id', handler: 'sale.update' },
    { method: 'DELETE', path: '/sale-transactions/:id', handler: 'sale.delete' },
  ],
};
