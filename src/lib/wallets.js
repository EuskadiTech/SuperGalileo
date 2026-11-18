export const WALLET_PREFIX = 'pagos:';
export const PERSON_PREFIX = 'personas:';
export const TYPES = ['Ingreso', 'Gasto', 'Transferencia'];
export const METHODS = ['Efectivo', 'Tarjeta', 'Otro'];
export const STATES = ['Completado', 'Pendiente', 'Cancelado'];
const currency = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

export const euro = (amount) => currency.format(amount / 100);
export const dataOf = (doc) => doc.data ?? doc;
export const personKey = (id) => (id ? PERSON_PREFIX + String(id).replace(/^personas:/, '') : '');
export const orderTicketKey = (orderId) => `${WALLET_PREFIX}coffee:${orderId}`;
export const visiblePerson = (person) => Boolean(person && person.Oculto !== true);
export const activeTicket = (ticket) => ticket.Estado === 'Completado';

export function readPrefix(db, prefix) {
	return db.allDocs({ startkey: prefix, endkey: `${prefix}\uffff`, include_docs: true });
}

export function cents(value) {
	const amount = Number(value ?? 0) * 100;
	const rounded = Math.round(amount);
	if (!Number.isSafeInteger(rounded) || Math.abs(amount - rounded) > 0.000001) {
		throw new Error('Importe inválido: usa como máximo dos decimales.');
	}
	return rounded;
}

export function transactionDeltas(ticket) {
	const result = new Map();
	if (!ticket?.WalletLedger || !activeTicket(ticket)) return result;
	const amount = cents(ticket.Monto);
	const source = personKey(ticket.Persona);
	if (ticket.Tipo === 'Ingreso') result.set(source, amount);
	if (ticket.Tipo === 'Gasto' && ticket.Metodo !== 'Efectivo') result.set(source, -amount);
	if (ticket.Tipo === 'Transferencia') {
		result.set(source, -amount);
		result.set(personKey(ticket.PersonaDestino), amount);
	}
	return result;
}

export function walletIndex(docs) {
	const deltas = new Map();
	const paidOrders = new Set();
	for (const doc of docs) {
		const ticket = dataOf(doc);
		for (const [id, amount] of transactionDeltas(ticket)) {
			deltas.set(id, (deltas.get(id) ?? 0) + amount);
		}
		if (activeTicket(ticket) && ticket.Origen === 'coffee_shop' && ticket.OrigenID) {
			paidOrders.add(ticket.OrigenID);
		}
	}
	return { deltas, paidOrders };
}

export function balanceFor(person, id, deltas) {
	return cents(person.Monedero_Balance) + (deltas.get(id) ?? 0);
}

export function watchWalletIndex(db, onUpdate, onError) {
	let stopped = false;
	let request = 0;
	async function reload() {
		const version = ++request;
		try {
			const { rows } = await readPrefix(db, WALLET_PREFIX);
			if (!stopped && version === request) onUpdate(walletIndex(rows.map(({ doc }) => doc)));
		} catch (error) {
			if (!stopped && version === request) onError(error);
		}
	}
	const feed = db
		.changes({ since: 'now', live: true })
		.on('change', ({ id }) => {
			if (id.startsWith(WALLET_PREFIX)) reload();
		})
		.on('error', onError);
	reload();
	return () => {
		stopped = true;
		feed.cancel();
	};
}

const pendingWrites = new WeakMap();

export function withWalletWrite(db, task) {
	const previous = pendingWrites.get(db) ?? Promise.resolve();
	const next = previous.then(() => {
		const locks = globalThis.navigator?.locks;
		return locks ? locks.request(`supergalileo:wallets:${db.name}`, task) : task();
	});
	pendingWrites.set(
		db,
		next.catch(() => {})
	);
	return next;
}

async function getOptional(db, id) {
	try {
		return await db.get(id);
	} catch (error) {
		if (error.status !== 404) throw error;
		return null;
	}
}

export async function saveTicket(db, { id, revision, draft, action = 'save', coffee }) {
	return withWalletWrite(db, async () => {
		const previousDoc = await getOptional(db, id);
		const previous = previousDoc && dataOf(previousDoc);
		if (previousDoc && !revision && activeTicket(previous) && coffee) {
			throw new Error('La comanda ya está cobrada. Consulta su ticket en el historial.');
		}
		const previousRevision = previousDoc?._rev;
		if (revision !== undefined && (!previous?.WalletLedger || previousRevision !== revision)) {
			throw new Error('El ticket ha cambiado o no pertenece al registro contable.');
		}
		if (previous && !revision && (!coffee || previous.Estado !== 'Revertido')) {
			throw new Error('Ya existe un ticket con ese identificador.');
		}
		if (previous?.Archivado) throw new Error('El ticket está archivado.');

		let data;
		if (action === 'archive' || action === 'reverse') {
			if (
				!revision ||
				previous.Estado === 'Revertido' ||
				(action === 'archive' && previous.Origen === 'coffee_shop')
			) {
				throw new Error('El ticket no se puede modificar.');
			}
			data =
				action === 'archive'
					? { ...previous, Archivado: true }
					: { ...previous, Estado: 'Revertido' };
		} else if (revision && previous.Estado === 'Revertido') {
			throw new Error('El ticket ya está revertido.');
		} else if (revision && previous.Origen === 'coffee_shop') {
			data = { ...previous, Notas: draft.Notas?.trim() || '' };
		} else {
			if (coffee) {
				if (!['Efectivo', 'Tarjeta'].includes(draft.Metodo) || id !== orderTicketKey(coffee.id)) {
					throw new Error('Método o ticket de cafetería no válido.');
				}
				draft = { ...draft, ...(await coffee.load()), Tipo: 'Gasto', Estado: 'Completado' };
			}
			const { Tipo, Metodo, Estado = 'Completado' } = draft;
			const Persona = personKey(draft.Persona).slice(PERSON_PREFIX.length);
			const PersonaDestino = personKey(draft.PersonaDestino).slice(PERSON_PREFIX.length);
			const amount = cents(draft.Monto);
			if (
				!TYPES.includes(Tipo) ||
				!METHODS.includes(Metodo) ||
				!STATES.includes(Estado) ||
				(Tipo === 'Ingreso' && Metodo !== 'Efectivo') ||
				amount <= 0
			) {
				throw new Error('Revisa el tipo, el método y el importe del movimiento.');
			}
			if (
				!Persona ||
				(Tipo === 'Transferencia' && (!PersonaDestino || PersonaDestino === Persona))
			) {
				throw new Error('Selecciona los monederos. El destino debe ser distinto del origen.');
			}
			data = {
				WalletLedger: true,
				Ticket: id.slice(WALLET_PREFIX.length),
				Fecha: revision ? previous.Fecha : new Date().toISOString(),
				Tipo,
				Metodo,
				Estado,
				Persona,
				Monto: amount / 100,
				Notas: draft.Notas?.trim() || '',
				...(Tipo === 'Transferencia' ? { PersonaDestino } : {}),
				...(coffee ? { Origen: 'coffee_shop', OrigenID: coffee.id, Comanda: draft.Comanda } : {}),
				...(previous && !revision
					? {
							Reversiones: [
								...(previous.Reversiones ?? []),
								{
									Fecha: previous.Fecha,
									Metodo: previous.Metodo,
									Monto: previous.Monto,
									Notas: previous.Notas,
									Persona: previous.Persona
								}
							]
						}
					: {})
			};
			const ids = [personKey(Persona), ...(data.PersonaDestino ? [personKey(PersonaDestino)] : [])];
			const [people, { rows }] = await Promise.all([
				Promise.all(ids.map((key) => getOptional(db, key))),
				readPrefix(db, WALLET_PREFIX)
			]);
			if (people.some((person) => !person || !visiblePerson(dataOf(person)))) {
				throw new Error('El monedero no existe o está oculto.');
			}
			const index = walletIndex(rows.filter(({ id: key }) => key !== id).map(({ doc }) => doc));
			if (coffee && index.paidOrders.has(coffee.id)) throw new Error('La comanda ya está cobrada.');
			const debit = transactionDeltas(data).get(ids[0]) ?? 0;
			const balance = balanceFor(dataOf(people[0]), ids[0], index.deltas);
			if (Metodo === 'Tarjeta' && debit < 0 && balance + debit < 0) {
				throw new Error(`Saldo insuficiente: ${euro(balance)} disponibles.`);
			}
		}

		// Both sides of a transfer and the coffee settlement live in the same revision.
		return db.put({ _id: id, ...(previousRevision ? { _rev: previousRevision } : {}), data });
	});
}

export function walletQrKey(text) {
	const value = text.trim();
	const prefixed =
		value.match(/(?:^|#)personas,([^,?&#]+)(?:[?&#]|$)/)?.[1] ??
		value.match(/\/people\/([^/?#]+)(?:[/?#]|$)/)?.[1] ??
		value.replace(/^personas:/, '');
	try {
		const id = decodeURIComponent(prefixed);
		return /^[\p{L}\p{N}_-]+$/u.test(id) ? personKey(id) : '';
	} catch {
		return '';
	}
}
