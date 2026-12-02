export const INVENTORY_PREFIX = 'inventory:';

export async function readInventory(db) {
	const result = await db.allDocs({
		startkey: INVENTORY_PREFIX,
		endkey: `${INVENTORY_PREFIX}\uffff`,
		include_docs: true
	});
	return result.rows.map(({ doc }) => doc).filter(Boolean);
}

export function stockAt(movements, productId, locationId) {
	return (
		movements.reduce((total, movement) => {
			if (movement.kind !== 'movement' || movement.productId !== productId) return total;
			const amount = Math.round(movement.quantity * 1e6);
			return (
				total +
				(movement.toId === locationId ? amount : 0) -
				(movement.fromId === locationId ? amount : 0)
			);
		}, 0) / 1e6
	);
}

export function createMovement(
	input,
	records,
	{ id = crypto.randomUUID(), now = new Date().toISOString() } = {}
) {
	const product = records.find(
		(r) => r._id === input.productId && r.kind === 'product' && !r.archived
	);
	if (!product) throw new Error('Selecciona un producto activo.');
	const quantity = Number(input.quantity);
	if (
		!Number.isFinite(quantity) ||
		quantity <= 0 ||
		quantity > 1e9 ||
		Math.abs(quantity * 1e6 - Math.round(quantity * 1e6)) > 0.00001
	)
		throw new Error(
			'La cantidad debe ser positiva, hasta mil millones y con un máximo de seis decimales.'
		);
	if (!['in', 'out', 'transfer'].includes(input.type))
		throw new Error('Tipo de movimiento inválido.');
	const fromId = input.type === 'in' ? '' : input.fromId;
	const toId = input.type === 'out' ? '' : input.toId;
	for (const locationId of [fromId, toId].filter(Boolean)) {
		if (!records.some((r) => r._id === locationId && r.kind === 'location' && !r.archived))
			throw new Error('Selecciona una ubicación activa.');
	}
	if ((input.type !== 'in' && !fromId) || (input.type !== 'out' && !toId))
		throw new Error('Falta una ubicación.');
	if (fromId && fromId === toId) throw new Error('El origen y el destino deben ser distintos.');
	if (fromId && stockAt(records, product._id, fromId) < quantity)
		throw new Error('No hay existencias suficientes en el origen.');
	const nameOf = (locationId) => records.find((r) => r._id === locationId)?.name || '';
	return {
		_id: `${INVENTORY_PREFIX}movement:${id}`,
		kind: 'movement',
		type: input.type,
		productId: product._id,
		productName: product.name,
		sku: product.sku || '',
		unit: product.unit,
		categoryId: product.categoryId || '',
		categoryName: records.find((r) => r._id === product.categoryId)?.name || '',
		fromId,
		toId,
		fromName: nameOf(fromId),
		toName: nameOf(toId),
		quantity,
		note: String(input.note || '').trim(),
		createdAt: now
	};
}

export function saveEntity(input, records, existing = null) {
	if (!['product', 'location', 'category'].includes(input.kind)) throw new Error('Tipo inválido.');
	const name = String(input.name || '').trim();
	if (!name) throw new Error('El nombre es obligatorio.');
	if (
		records.some(
			(r) =>
				r.kind === input.kind &&
				r._id !== existing?._id &&
				!r.archived &&
				r.name.toLocaleLowerCase() === name.toLocaleLowerCase()
		)
	)
		throw new Error('Ya existe un registro activo con ese nombre.');
	const entity = {
		...existing,
		_id: existing?._id || `${INVENTORY_PREFIX}${input.kind}:${crypto.randomUUID()}`,
		kind: input.kind,
		name,
		archived: existing?.archived || false
	};
	if (input.kind === 'product') {
		const sku = String(input.sku || '').trim();
		if (sku && records.some((r) => r.kind === 'product' && r._id !== entity._id && r.sku === sku))
			throw new Error('La referencia ya está en uso.');
		if (
			input.categoryId &&
			!records.some(
				(r) =>
					r._id === input.categoryId &&
					r.kind === 'category' &&
					(!r.archived || existing?.categoryId === r._id)
			)
		)
			throw new Error('Categoría inválida.');
		const unit = String(input.unit || '').trim();
		if (!unit) throw new Error('La unidad es obligatoria.');
		if (
			existing &&
			existing.unit !== unit &&
			records.some((r) => r.kind === 'movement' && r.productId === entity._id)
		)
			throw new Error('No se puede cambiar la unidad de un producto con movimientos.');
		Object.assign(entity, { sku, unit, categoryId: input.categoryId || '' });
	}
	return entity;
}

export function movementCsv(movements) {
	const fields = [
		'createdAt',
		'type',
		'productName',
		'sku',
		'categoryName',
		'fromName',
		'toName',
		'quantity',
		'unit',
		'note'
	];
	const quote = (value) =>
		`"${String(value ?? '')
			.replace(/^[=+@\-\t\r]/, "'$&")
			.replaceAll('"', '""')}"`;
	return (
		'\uFEFF' +
		[fields, ...movements.map((m) => fields.map((f) => m[f]))]
			.map((row) => row.map(quote).join(','))
			.join('\r\n')
	);
}
