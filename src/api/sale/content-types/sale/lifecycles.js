"use strict";

const PRODUCT_UID = "api::product.product";
const SALE_UID = "api::sale.sale";

function getProductId(v) {
  if (!v) return null;
  if (typeof v === "number") return v;
  if (typeof v === "string") return Number(v) || null;

  if (v.connect && v.connect[0] && v.connect[0].id) return v.connect[0].id;
  if (v.id) return v.id;

  return null;
}

function linesToQtyMap(lines) {
  const map = new Map();
  for (const line of lines || []) {
    const productId = getProductId(line && line.product);
    const qty = Number(line && line.quantity) || 0;
    if (!productId || qty <= 0) continue;
    map.set(productId, (map.get(productId) || 0) + qty);
  }
  return map;
}

function diffQtyMaps(oldMap, newMap) {
  const allKeys = new Set([...oldMap.keys(), ...newMap.keys()]);
  const deltas = new Map();
  for (const k of allKeys) {
    const oldQty = oldMap.get(k) || 0;
    const newQty = newMap.get(k) || 0;
    const delta = newQty - oldQty;
    if (delta !== 0) deltas.set(k, delta);
  }
  return deltas;
}

module.exports = {
  // ---------- CREATE ----------
  async beforeCreate(event) {
    const data = event.params && event.params.data;
    const newMap = linesToQtyMap(data && data.products);

    for (const [productId, qty] of newMap.entries()) {
      const product = await strapi.entityService.findOne(
        PRODUCT_UID,
        productId,
        {
          fields: ["Stock"],
        }
      );

      const stock = Number(product && product.Stock) || 0;

      if (stock < qty) {
        throw new Error(
          `Not enough stock. Product ${productId}: available ${stock}, requested ${qty}`
        );
      }
    }
  },

  async afterCreate(event) {
    const saleId = event.result && event.result.id;
    if (!saleId) return;

    // ✅ Re-fetch with populate so product relation exists
    const sale = await strapi.entityService.findOne(SALE_UID, saleId, {
      populate: { products: { populate: { product: true } } },
    });

    const newMap = linesToQtyMap(sale && sale.products);

    for (const [productId, qty] of newMap.entries()) {
      const product = await strapi.entityService.findOne(
        PRODUCT_UID,
        productId,
        {
          fields: ["Stock"],
        }
      );

      const stock = Number(product && product.Stock) || 0;

      await strapi.entityService.update(PRODUCT_UID, productId, {
        data: { Stock: stock - qty },
      });
    }
  },

  // ---------- UPDATE ----------
  async beforeUpdate(event) {
    const saleId = event.params && event.params.where && event.params.where.id;
    if (!saleId) return;

    const oldSale = await strapi.entityService.findOne(SALE_UID, saleId, {
      populate: { products: { populate: { product: true } } },
    });

    const oldMap = linesToQtyMap(oldSale && oldSale.products);

    // ✅ data on update may not be populated, so re-fetch AFTER update too
    // but for validation we can only validate positive deltas after we compute newMap
    const incoming = event.params && event.params.data;
    const incomingMap = linesToQtyMap(incoming && incoming.products);

    const deltas = diffQtyMaps(oldMap, incomingMap);

    for (const [productId, delta] of deltas.entries()) {
      if (delta <= 0) continue;

      const product = await strapi.entityService.findOne(
        PRODUCT_UID,
        productId,
        {
          fields: ["Stock"],
        }
      );

      const stock = Number(product && product.Stock) || 0;

      if (stock < delta) {
        throw new Error(
          `Not enough stock to update sale. Product ${productId}: available ${stock}, additional needed ${delta}`
        );
      }
    }

    event.state = event.state || {};
    event.state.__oldQtyMap = oldMap;
  },

  async afterUpdate(event) {
    const saleId = event.result && event.result.id;
    if (!saleId) return;

    const oldMap = (event.state && event.state.__oldQtyMap) || new Map();

    // ✅ Re-fetch updated sale with populate
    const sale = await strapi.entityService.findOne(SALE_UID, saleId, {
      populate: { products: { populate: { product: true } } },
    });

    const newMap = linesToQtyMap(sale && sale.products);
    const deltas = diffQtyMaps(oldMap, newMap);

    for (const [productId, delta] of deltas.entries()) {
      const product = await strapi.entityService.findOne(
        PRODUCT_UID,
        productId,
        {
          fields: ["Stock"],
        }
      );

      const stock = Number(product && product.Stock) || 0;

      // delta > 0 => decrease; delta < 0 => restore
      await strapi.entityService.update(PRODUCT_UID, productId, {
        data: { Stock: stock - delta },
      });
    }
  },

  // ---------- DELETE ----------
  async beforeDelete(event) {
    const saleId = event.params && event.params.where && event.params.where.id;
    if (!saleId) return;

    const oldSale = await strapi.entityService.findOne(SALE_UID, saleId, {
      populate: { products: { populate: { product: true } } },
    });

    event.state = event.state || {};
    event.state.__oldQtyMap = linesToQtyMap(oldSale && oldSale.products);
  },

  async afterDelete(event) {
    const oldMap = (event.state && event.state.__oldQtyMap) || new Map();

    for (const [productId, qty] of oldMap.entries()) {
      const product = await strapi.entityService.findOne(
        PRODUCT_UID,
        productId,
        {
          fields: ["Stock"],
        }
      );

      const stock = Number(product && product.Stock) || 0;

      await strapi.entityService.update(PRODUCT_UID, productId, {
        data: { Stock: stock + qty },
      });
    }
  },
};
