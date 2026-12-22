// Everything the engine needs, assembled from the content files.
import type { Content } from '../core/types.ts';
import { AILMENTS } from './ailments.ts';
import { BOSSES } from './bosses.ts';
import { ENDINGS } from './endings.ts';
import { ERAS } from './eras.ts';
import { EVENTS } from './events.ts';
import { HOTELS } from './hotels.ts';
import { ROUTES } from './routes.ts';
import { FLAVOR, NAMES, ORDERS, SHOP, TRAITS } from './world.ts';

export const CONTENT: Content = {
  eras: ERAS,
  routes: ROUTES,
  orders: ORDERS,
  traits: TRAITS,
  shop: SHOP,
  hotels: HOTELS,
  names: NAMES,
  flavor: FLAVOR,
  events: EVENTS,
  ailments: AILMENTS,
  bosses: BOSSES,
  endings: ENDINGS,
};
