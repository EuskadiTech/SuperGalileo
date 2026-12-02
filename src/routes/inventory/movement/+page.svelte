<script>
	import { getContext } from 'svelte';
	import InventoryNav from '$lib/comp/inventory/InventoryNav.svelte';

	const inventory = getContext('inventory');
	const stock = (productId, locationId) =>
		inventory.stockAt(inventory.records, productId, locationId);
	const unitFor = (id) => inventory.products.find((product) => product._id === id)?.unit || '';
	const operationTypes = [
		{ value: 'in', title: 'Recepción', description: 'Entrada de productos', mark: 'IN' },
		{ value: 'out', title: 'Entrega', description: 'Salida de productos', mark: 'OUT' },
		{ value: 'transfer', title: 'Traslado', description: 'Entre ubicaciones', mark: 'TR' }
	];
	function submit(event) {
		inventory.submitMovement(event);
	}
</script>

<svelte:head><title>Nuevo movimiento · Inventario</title></svelte:head>

<main class="inventory-page">
	<InventoryNav current="movement" />
	<header class="page-title">
		<div>
			<p class="eyebrow">OPERACIONES</p>
			<h2>Nuevo movimiento</h2>
			<p>Actualiza las existencias con una recepción, entrega o traslado.</p>
		</div>
		<a class="back-link" href="/inventory/history"
			>Ver historial <span aria-hidden="true">›</span></a
		>
	</header>

	<form onsubmit={submit}>
		<fieldset disabled={inventory.busy}>
			<legend>¿Qué operación quieres realizar?</legend>
			<div class="type-options" role="group" aria-label="Tipo de movimiento">
				{#each operationTypes as operation (operation.value)}
					<button
						type="button"
						class:selected={inventory.type === operation.value}
						aria-pressed={inventory.type === operation.value}
						onclick={() => (inventory.type = operation.value)}
					>
						<span class="type-mark">{operation.mark}</span>
						<span class="type-copy"
							><strong>{operation.title}</strong><small>{operation.description}</small></span
						>
					</button>
				{/each}
			</div>

			<div class="form-divider"></div>
			<div class="form-grid">
				<label class="wide"
					>Producto
					<select required bind:value={inventory.productId}>
						<option value="">Seleccionar producto</option>
						{#each inventory.products.filter((product) => !product.archived) as product (product._id)}
							<option value={product._id}>{product.name} · {product.unit}</option>
						{/each}
					</select>
				</label>
				{#if inventory.type !== 'in'}
					<label
						>Origen
						<select required bind:value={inventory.fromId}>
							<option value="">Seleccionar ubicación de origen</option>
							{#each inventory.locations.filter((location) => !location.archived) as location (location._id)}
								<option value={location._id}>{location.name}</option>
							{/each}
						</select>
					</label>
				{/if}
				{#if inventory.type !== 'out'}
					<label
						>Destino
						<select required bind:value={inventory.toId}>
							<option value="">Seleccionar ubicación de destino</option>
							{#each inventory.locations.filter((location) => !location.archived) as location (location._id)}
								<option value={location._id}>{location.name}</option>
							{/each}
						</select>
					</label>
				{/if}
				<label
					>Cantidad
					<div class="quantity-input">
						<input
							required
							type="number"
							min="0.000001"
							max="1000000000"
							step="0.000001"
							bind:value={inventory.quantity}
							aria-describedby="quantity-help"
						/>
						<span>{unitFor(inventory.productId) || 'ud'}</span>
					</div>
					<small id="quantity-help">Hasta seis decimales.</small>
				</label>
				<label class="wide"
					>Motivo o referencia <span class="optional">(opcional)</span>
					<textarea
						bind:value={inventory.note}
						placeholder="Ej. recepción de pedido, consumo o ajuste…"></textarea>
				</label>
			</div>

			{#if inventory.productId && inventory.fromId && inventory.type !== 'in'}
				<p class="stock-note">
					<span class="available-dot" aria-hidden="true"></span>Disponible en origen:
					<strong
						>{stock(inventory.productId, inventory.fromId)} {unitFor(inventory.productId)}</strong
					>
				</p>
			{/if}
			<div class="form-footer">
				<p>El movimiento se guardará en el historial del inventario.</p>
				<button class="submit" type="submit"
					>{inventory.busy ? 'Guardando…' : 'Confirmar movimiento'}</button
				>
			</div>
		</fieldset>
	</form>
</main>

<style>
	.inventory-page {
		color: var(--ink);
	}
	.page-title {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 1rem;
		margin: 0 0 1rem;
	}
	.eyebrow {
		margin: 0 0 0.25rem;
		color: var(--accent);
		font-size: 0.65rem;
		font-weight: 750;
		letter-spacing: 0.11em;
	}
	h2 {
		margin: 0;
		color: var(--ink);
		font-size: 1.28rem;
		font-weight: 650;
		line-height: 1.3;
		text-align: left;
	}
	.page-title p:last-child {
		margin: 0.25rem 0 0;
		color: var(--muted);
		font-size: 0.84rem;
		line-height: 1.45;
	}
	.back-link {
		color: var(--accent);
		font-size: 0.8rem;
		font-weight: 600;
		text-decoration: none;
		white-space: nowrap;
	}
	.back-link:hover {
		text-decoration: underline;
	}
	form {
		max-width: 860px;
		padding: 1.15rem;
		border: 1px solid var(--line);
		border-radius: 5px;
		background: #fff;
	}
	fieldset {
		min-width: 0;
		border: 0;
		padding: 0;
	}
	legend {
		margin-bottom: 0.75rem;
		color: var(--ink);
		font-size: 0.9rem;
		font-weight: 650;
	}
	.type-options {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.55rem;
	}
	.type-options button {
		display: flex;
		min-height: 65px;
		align-items: center;
		gap: 0.6rem;
		padding: 0.6rem;
		border: 1px solid var(--line);
		border-radius: 4px;
		background: #fff;
		color: var(--ink);
		text-align: left;
		cursor: pointer;
	}
	.type-options button:hover,
	.type-options button.selected {
		border-color: #a9889f;
		background: #fbf8fa;
	}
	.type-options button.selected {
		box-shadow: inset 0 0 0 1px var(--accent);
	}
	.type-mark {
		display: grid;
		width: 34px;
		height: 34px;
		flex: 0 0 34px;
		place-items: center;
		border-radius: 4px;
		background: #f2eaf1;
		color: var(--accent);
		font-size: 0.6rem;
		font-weight: 750;
	}
	.type-copy {
		display: grid;
		gap: 0.15rem;
	}
	.type-copy strong {
		font-size: 0.77rem;
		font-weight: 650;
	}
	.type-copy small,
	.form-grid small {
		color: var(--muted);
		font-size: 0.69rem;
		font-weight: 400;
	}
	.form-divider {
		height: 1px;
		margin: 1rem 0;
		background: #efedf0;
	}
	.form-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.8rem 0.9rem;
	}
	label {
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 0.32rem;
		margin: 0;
		color: #4d4953;
		font-size: 0.75rem;
		font-weight: 600;
	}
	.wide {
		grid-column: 1/-1;
	}
	input,
	select,
	textarea {
		width: 100%;
		min-height: 37px;
		padding: 0.5rem 0.65rem;
		border: 1px solid #d5d2d9;
		border-radius: 4px;
		background: #fff;
		color: var(--ink);
		font: inherit;
		font-size: 0.8rem;
	}
	textarea {
		min-height: 78px;
		resize: vertical;
	}
	.quantity-input {
		position: relative;
	}
	.quantity-input input {
		padding-right: 3rem;
	}
	.quantity-input span {
		position: absolute;
		top: 50%;
		right: 0.7rem;
		color: #8b8791;
		font-size: 0.75rem;
		transform: translateY(-50%);
	}
	.optional {
		color: #9a96a0;
		font-size: 0.68rem;
		font-weight: 400;
	}
	.stock-note {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		margin: 0.8rem 0 0;
		padding: 0.65rem 0.75rem;
		border: 1px solid #dbeadf;
		border-radius: 4px;
		background: #f6faf7;
		color: #41644b;
		font-size: 0.78rem;
	}
	.available-dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: #4d9a64;
	}
	.form-footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-top: 1rem;
		padding-top: 0.85rem;
		border-top: 1px solid #efedf0;
	}
	.form-footer p {
		margin: 0;
		color: var(--muted);
		font-size: 0.73rem;
	}
	.submit {
		min-height: 36px;
		padding: 0.5rem 0.85rem;
		border: 1px solid var(--accent);
		border-radius: 4px;
		background: var(--accent);
		color: #fff;
		font: inherit;
		font-size: 0.8rem;
		font-weight: 650;
		cursor: pointer;
	}
	.submit:hover {
		background: var(--accent-dark);
	}
	.submit:disabled {
		opacity: 0.65;
		cursor: wait;
	}
	@media (max-width: 600px) {
		.page-title {
			align-items: flex-start;
			flex-direction: column;
		}
		form {
			padding: 0.85rem;
		}
		.type-options {
			grid-template-columns: 1fr;
		}
		.type-options button {
			min-height: 54px;
		}
		.form-grid {
			grid-template-columns: 1fr;
		}
		.wide {
			grid-column: auto;
		}
		.form-footer {
			align-items: stretch;
			flex-direction: column;
		}
		.submit {
			width: 100%;
		}
	}
</style>
