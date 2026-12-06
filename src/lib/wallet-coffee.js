import {
	calculateOrderPrice,
	COFFEE_PREFIX,
	normalizePrices,
	parseOrder,
	orderSummary
} from './coffee.js';
import {
	activeTicket,
	dataOf,
	orderTicketKey,
	personKey,
	readPrefix,
	saveTicket,
	walletIndex,
	withWalletWrite,
	WALLET_PREFIX
} from './wallets.js';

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

export async function pendingCoffeeOrders(db) {
	const [{ rows: orderRows }, { paidOrders }] = await Promise.all([
		db.allDocs({
			startkey: COFFEE_PREFIX,
			endkey: `${COFFEE_PREFIX}\uffff`,
			include_docs: true
		}),
		readPrefix(db, WALLET_PREFIX).then(({ rows }) => walletIndex(rows.map(({ doc }) => doc)))
	]);

	return orderRows.map(({ doc }) => doc).filter((order) => order && !paidOrders.has(order._id));
}

export async function autoCheckoutCoffee(db, { method = 'Tarjeta', onProgress, orderIds } = {}) {
	if (!['Efectivo', 'Tarjeta'].includes(method)) throw new Error('Método de cobro no válido.');
	const allowed = orderIds && new Set(orderIds);
	const pending = (await pendingCoffeeOrders(db)).filter((order) => !allowed || allowed.has(order._id));
	const result = { total: pending.length, charged: 0, failed: [] };

	for (const order of pending) {
		try {
			await saveTicket(db, {
				id: orderTicketKey(order._id),
				draft: {
					Tipo: 'Gasto',
					Metodo: method,
					Monto: 0,
					Persona: personKey(dataOf(order).Persona)
				},
				coffee: {
					id: order._id,
					load: () => loadCoffeeCheckout(db, order._id)
				}
			});
			result.charged += 1;
		} catch (error) {
			result.failed.push({ order, error });
		}
		onProgress?.(result);
	}

	return result;
}
