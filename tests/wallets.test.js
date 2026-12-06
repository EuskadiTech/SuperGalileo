import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import PouchDB from 'pouchdb';
import {
	balanceFor,
	orderTicketKey,
	readPrefix,
	saveTicket,
	WALLET_PREFIX,
	walletIndex,
	walletQrKey
} from '../src/lib/wallets.js';
import { autoCheckoutCoffee, changeCoffeeOrder, loadCoffeeCheckout, pendingCoffeeOrders } from '../src/lib/wallet-coffee.js';
import {
	activityLevel,
	calendarDays,
	dailyWalletTotals,
	localDateKey
} from '../src/lib/wallet-calendar.js';

async function fixture(t) {
	const folder = await mkdtemp(join(tmpdir(), 'galileo-wallet-test-'));
	const db = new PouchDB(join(folder, 'database'));
	t.after(async () => {
		await db.destroy();
		await rm(folder, { force: true, recursive: true });
	});
	await db.bulkDocs([
		{ _id: 'personas:ana', data: { Monedero_Balance: 10 } },
		{ _id: 'personas:bea', data: { Monedero_Balance: 1 } },
		{ _id: 'personas:hidden', data: { Oculto: true } },
		{
			_id: 'pagos:old',
			data: { Tipo: 'Ingreso', Metodo: 'Efectivo', Persona: 'ana', Monto: 5, Estado: 'Completado' }
		}
	]);
	return db;
}

async function indexFor(db) {
	return walletIndex((await readPrefix(db, WALLET_PREFIX)).rows.map(({ doc }) => doc));
}

async function balances(db) {
	const { deltas } = await indexFor(db);
	return Promise.all(
		['ana', 'bea'].map(async (name) => {
			const id = `personas:${name}`;
			return balanceFor((await db.get(id)).data, id, deltas);
		})
	);
}

const draft = {
	Tipo: 'Transferencia',
	Metodo: 'Tarjeta',
	Persona: 'ana',
	PersonaDestino: 'bea',
	Monto: 3.19
};

test('transfer credits and debits together; edit replaces the effects; reversal removes both', async (t) => {
	const db = await fixture(t);
	const id = 'pagos:transfer';
	const { rev } = await saveTicket(db, { id, draft });
	assert.deepEqual(await balances(db), [681, 419]);
	const edited = await saveTicket(db, { id, revision: rev, draft: { ...draft, Monto: 10 } });
	assert.deepEqual(await balances(db), [0, 1100]);
	await assert.rejects(saveTicket(db, { id, revision: rev, action: 'reverse' }), /ha cambiado/);
	await saveTicket(db, { id, revision: edited.rev, action: 'reverse' });
	assert.deepEqual(await balances(db), [1000, 100]);
});

test('cash costs do not affect the wallet; cash deposits have no promotional bonus; archive preserves effects', async (t) => {
	const db = await fixture(t);
	const cash = { Tipo: 'Gasto', Metodo: 'Efectivo', Persona: 'ana', Monto: 7 };
	const expense = await saveTicket(db, { id: 'pagos:cash', draft: cash });
	await saveTicket(db, { id: 'pagos:cash', revision: expense.rev, action: 'reverse' });
	const deposit = await saveTicket(db, {
		id: 'pagos:deposit',
		draft: { ...cash, Tipo: 'Ingreso' }
	});
	await saveTicket(db, { id: 'pagos:deposit', revision: deposit.rev, action: 'archive' });
	assert.deepEqual(await balances(db), [1700, 100]);
	assert.equal((await db.get('pagos:deposit')).data.Archivado, true);
});

test('invalid movements do not persist; parallel card debits in one database cannot overspend', async (t) => {
	const db = await fixture(t);
	await assert.rejects(
		saveTicket(db, { id: 'pagos:hidden', draft: { ...draft, PersonaDestino: 'hidden' } }),
		/oculto/
	);
	await assert.rejects(
		saveTicket(db, { id: 'pagos:self', draft: { ...draft, PersonaDestino: 'ana' } }),
		/distinto/
	);
	await assert.rejects(
		saveTicket(db, { id: 'pagos:precision', draft: { ...draft, Monto: 0.001 } }),
		/decimales/
	);
	const results = await Promise.allSettled(
		['pagos:first', 'pagos:second'].map((id) =>
			saveTicket(db, { id, draft: { ...draft, Monto: 7 } })
		)
	);
	assert.deepEqual(
		results.map(({ status }) => status),
		['fulfilled', 'rejected']
	);
	assert.match(results[1].reason.message, /Saldo insuficiente/);
	assert.deepEqual(await balances(db), [300, 800]);
});

test('coffee uses current price and person, cannot be double charged, and reopens on reversal', async (t) => {
	const db = await fixture(t);
	const order = 'supercafe:order';
	await db.put({ _id: order, data: { Persona: 'ana', Comanda: '{}' } });
	await db.put({ _id: 'config:precios_cafe', servicio_base: 240 });
	const id = orderTicketKey(order);
	const coffee = { id: order, load: () => loadCoffeeCheckout(db, order) };
	const input = { id, coffee, draft: { ...draft, Persona: 'bea' } };
	const { rev } = await saveTicket(db, input);
	assert.deepEqual(await balances(db), [760, 100]);
	assert.ok((await indexFor(db)).paidOrders.has(order));
	await assert.rejects(saveTicket(db, input), /ya está cobrada/);
	await assert.rejects(
		changeCoffeeOrder(db, order, () => assert.fail('paid order must not change')),
		/ya está cobrada/
	);
	await saveTicket(db, { id, revision: rev, action: 'reverse' });
	assert.deepEqual(await balances(db), [1000, 100]);
	assert.ok(!(await indexFor(db)).paidOrders.has(order));
	await saveTicket(db, { ...input, draft: { ...draft, Metodo: 'Efectivo' } });
	assert.deepEqual(await balances(db), [1000, 100]);
	assert.equal((await db.get(id)).data.Reversiones[0].Monto, 2.4);
});

test('automatic checkout only charges the orders included in the confirmation', async (t) => {
	const db = await fixture(t);
	await db.put({ _id: 'config:precios_cafe', servicio_base: 240 });
	await db.put({ _id: 'supercafe:first', data: { Persona: 'ana', Comanda: '{}' } });
	const confirmed = (await pendingCoffeeOrders(db)).map((order) => order._id);
	await db.put({ _id: 'supercafe:later', data: { Persona: 'ana', Comanda: '{}' } });
	const result = await autoCheckoutCoffee(db, { orderIds: confirmed });
	assert.equal(result.charged, 1);
	assert.equal(result.failed.length, 0);
	assert.deepEqual((await pendingCoffeeOrders(db)).map((order) => order._id), ['supercafe:later']);
});

test('calendar totals count completed incomes and expenses, including archived entries, by local date', () => {
	const date = '2026-11-18';
	const entries = [
		{ Fecha: date, Tipo: 'Ingreso', Monto: 2.25, Estado: 'Completado' },
		{ Fecha: date, Tipo: 'Gasto', Monto: 0.75, Estado: 'Completado', Archivado: true },
		{ Fecha: date, Tipo: 'Gasto', Monto: 9, Estado: 'Revertido' },
		{ Fecha: date, Tipo: 'Ingreso', Monto: 5, Estado: 'Pendiente' },
		{ Fecha: date, Tipo: 'Transferencia', Monto: 7, Estado: 'Completado' },
		{ Fecha: 'invalid', Tipo: 'Ingreso', Monto: 1, Estado: 'Completado' }
	];
	assert.deepEqual(dailyWalletTotals(entries).get(date), { ingresos: 225, gastos: 75 });
	assert.equal(dailyWalletTotals(entries).size, 1);
	assert.equal(localDateKey('2026-02-30'), '');
	assert.equal(localDateKey(new Date(2026, 0, 1, 0, 30).toISOString()), '2026-01-01');
});

test('heatmap levels represent relative transaction volume, not net balance', () => {
	assert.equal(activityLevel({ ingresos: 0, gastos: 0 }, 1000), 0);
	assert.equal(activityLevel({ ingresos: 100, gastos: 100 }, 1000), 1);
	assert.equal(activityLevel({ ingresos: 250, gastos: 250 }, 1000), 2);
	assert.equal(activityLevel({ ingresos: 600, gastos: 400 }, 1000), 4);
	assert.equal(activityLevel({ ingresos: 0, gastos: 0 }, 0), 0);
});

test('calendar builds a Monday-first leap-year month', () => {
	const days = calendarDays(2024, 1);
	assert.deepEqual(days.slice(0, 4), [null, null, null, { key: '2024-02-01', day: 1 }]);
	assert.deepEqual(days.at(-1), { key: '2024-02-29', day: 29 });
});

test('wallet QR accepts old hashes and current person links but rejects unrelated payloads', () => {
	assert.equal(walletQrKey('https://example.test/#personas,ana?x=1'), 'personas:ana');
	assert.equal(walletQrKey('https://example.test/people/ana_1'), 'personas:ana_1');
	assert.equal(walletQrKey('personas:ana'), 'personas:ana');
	assert.equal(walletQrKey('https://example.test/#pagos,ana'), '');
});
