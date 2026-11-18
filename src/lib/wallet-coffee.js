import {
	calculateOrderPrice,
	COFFEE_PREFIX,
	normalizePrices,
	parseOrder,
	orderSummary
} from './coffee.js';
import { activeTicket, dataOf, orderTicketKey, personKey, withWalletWrite } from './wallets.js';

export function changeCoffeeOrder(db, id, write) {
	return withWalletWrite(db, async () => {
		const payment = await db.get(orderTicketKey(id)).catch((error) => {
			if (error.status !== 404) throw error;
			return null;
		});
		if (payment && activeTicket(dataOf(payment))) throw new Error('La comanda ya está cobrada.');
		return write();
	});
}

export async function loadCoffeeCheckout(db, id) {
	if (!id.startsWith(COFFEE_PREFIX) || id.length === COFFEE_PREFIX.length) {
		throw new Error('Comanda no válida.');
	}
	const [doc, config] = await Promise.all([
		db.get(id),
		db.get('config:precios_cafe').catch((error) => {
			if (error.status !== 404) throw error;
			return null;
		})
	]);
	const order = dataOf(doc);
	const summary = orderSummary(order);
	return {
		Persona: personKey(order.Persona),
		Monto:
			calculateOrderPrice(parseOrder(order.Comanda), normalizePrices(config && dataOf(config))) /
			100,
		Comanda: summary,
		revision: doc._rev
	};
}

export const checkoutHref = (orderId) => `/wallets/terminal?coffee=${encodeURIComponent(orderId)}`;
