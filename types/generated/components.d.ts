import type { Schema, Struct } from '@strapi/strapi';

export interface SharedSaleitem extends Struct.ComponentSchema {
  collectionName: 'components_shared_saleitems';
  info: {
    displayName: 'Saleitem';
    icon: 'book';
  };
  attributes: {
    Price: Schema.Attribute.Decimal;
    product: Schema.Attribute.Relation<'oneToOne', 'api::product.product'>;
    quantity: Schema.Attribute.Integer;
  };
}

declare module '@strapi/strapi' {
  export module Public {
    export interface ComponentSchemas {
      'shared.saleitem': SharedSaleitem;
    }
  }
}
