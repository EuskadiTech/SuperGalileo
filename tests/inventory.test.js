import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMovement, stockAt, saveEntity, movementCsv } from '../src/lib/inventory.js';
const base = [
	{ _id: 'p', kind: 'product', name: 'Café', sku: 'CAF', unit: 'kg', categoryId: 'c' },
	{ _id: 'c', kind: 'category', name: 'Alimentos' },
	{ _id: 'a', kind: 'location', name: 'Almacén' },
	{ _id: 'b', kind: 'location', name: 'Cocina' }
];
const movement = (input, records = base) =>
	createMovement({ productId: 'p', quantity: 5, toId: 'a', type: 'in', ...input }, records);
test('entries, transfers and exits preserve totals and history snapshots', () => {
	const records = [...base, movement({})];
	const transfer = movement({ type: 'transfer', fromId: 'a', toId: 'b', quantity: 2 }, records);
	records.push(transfer);
	assert.equal(stockAt(records, 'p', 'a'), 3);
	assert.equal(stockAt(records, 'p', 'b'), 2);
	assert.equal(transfer.categoryName, 'Alimentos');
	assert.equal(transfer.fromName, 'Almacén');
	records.push(movement({ type: 'out', fromId: 'b', quantity: 1 }, records));
	assert.equal(stockAt(records, 'p', 'b'), 1);
	assert.equal(stockAt(records, 'other', 'a'), 0);
});
test('invalid movements cannot write stock', () => {
	for (const quantity of [0, -1, NaN, Infinity, 0.0000001, 1e10])
		assert.throws(() => movement({ quantity }));
	assert.throws(() => movement({ type: 'out', fromId: 'a' }), /suficientes/);
	assert.throws(() => movement({ type: 'transfer', fromId: 'a', toId: 'a' }), /distintos/);
	assert.throws(() => movement({ toId: '' }), /ubicación/);
	assert.throws(() => movement({ toId: 'missing' }), /ubicación/);
	assert.throws(
		() =>
			movement(
				{},
				base.map((r) => (r._id === 'p' ? { ...r, archived: true } : r))
			),
		/activo/
	);
});
test('fractional quantities do not accumulate floating-point drift', () => {
	const records = [...base, movement({ quantity: 0.3 })];
	records.push(movement({ type: 'out', fromId: 'a', quantity: 0.1 }, records));
	assert.equal(stockAt(records, 'p', 'a'), 0.2);
	records.push(movement({ type: 'out', fromId: 'a', quantity: 0.2 }, records));
	assert.equal(stockAt(records, 'p', 'a'), 0);
});
test('catalog protects names, references and units already used in history', () => {
	assert.throws(() => saveEntity({ kind: 'location', name: ' almacén ' }, base), /existe/);
	assert.throws(
		() => saveEntity({ kind: 'product', name: 'Otro', sku: 'CAF', unit: 'kg' }, base),
		/referencia/
	);
	assert.throws(
		() =>
			saveEntity({ kind: 'product', name: 'Café', unit: 'ud' }, [...base, movement({})], base[0]),
		/unidad/
	);
	const updated = saveEntity(
		{ kind: 'product', name: 'Café nuevo', unit: 'kg' },
		[...base, movement({})],
		base[0]
	);
	assert.equal(updated._id, 'p');
	assert.equal(movement({}).productName, 'Café');
});
test('CSV preserves quoted text and neutralizes spreadsheet formulas', () => {
	const csv = movementCsv([movement({ note: '=SUM(1,2) "test"\nsecond' })]);
	assert.ok(csv.includes("'=SUM(1,2)"));
	assert.ok(csv.includes('""test""\nsecond'));
	assert.ok(csv.includes('Alimentos'));
});
