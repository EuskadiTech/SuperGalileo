<script>
	import { getContext } from 'svelte';
	import InventoryNav from '$lib/comp/inventory/InventoryNav.svelte';

	const inventory = getContext('inventory');
	const dateLabel = (value) =>
		new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(
			new Date(value)
		);
</script>

<svelte:head><title>Historial de movimientos · Inventario</title></svelte:head>

<main class="inventory-page">
	<InventoryNav current="history" />
	<header class="page-title">
		<div>
			<p class="eyebrow">TRAZABILIDAD</p>
			<h2>Historial de movimientos</h2>
			<p>Consulta y exporta las operaciones registradas en tu almacén.</p>
		</div>
		<button class="export" type="button" onclick={inventory.exportCsv}
			><span aria-hidden="true">↓</span> Exportar CSV</button
		>
	</header>

	<section class="history-panel" aria-label="Movimientos de inventario">
		<div class="filters" role="search">
			<label class="search-field"
				><span aria-hidden="true">⌕</span><input
					bind:value={inventory.search}
					aria-label="Buscar en el historial"
					placeholder="Producto, referencia o motivo…"
				/></label
			>
			<label
				>Ubicación<select bind:value={inventory.locationFilter}
					><option value="">Todas</option
					>{#each inventory.locations as location (location._id)}<option value={location._id}
							>{location.name}{location.archived ? ' (archivada)' : ''}</option
						>{/each}</select
				></label
			>
			<label
				>Categoría<select bind:value={inventory.categoryFilter}
					><option value="">Todas</option
					>{#each inventory.categories as category (category._id)}<option value={category._id}
							>{category.name}</option
						>{/each}</select
				></label
			>
			<label>Desde <input type="date" bind:value={inventory.since} /></label>
			<label>Hasta <input type="date" bind:value={inventory.until} /></label>
		</div>
		<div class="table-toolbar">
			<p role="status" aria-live="polite">
				<strong>{inventory.history.length}</strong>
				{inventory.history.length === 1 ? 'movimiento' : 'movimientos'}
			</p>
			<span>Las fechas se muestran según tu zona horaria</span>
		</div>
		<div class="table-wrap">
			<table>
				<caption class="sr-only">Historial de movimientos de inventario</caption>
				<thead
					><tr
						><th scope="col">Fecha</th><th scope="col">Tipo</th><th scope="col">Producto</th><th
							scope="col">Origen</th
						><th scope="col">Destino</th><th scope="col" class="quantity-col">Cantidad</th><th
							scope="col">Motivo</th
						></tr
					></thead
				>
				<tbody>
					{#each inventory.history as movement (movement._id)}
						<tr>
							<td class="date-cell">{dateLabel(movement.createdAt)}</td>
							<td
								><span
									class="type-badge"
									class:incoming={movement.type === 'in'}
									class:outgoing={movement.type === 'out'}>{inventory.labels[movement.type]}</span
								></td
							>
							<td
								><strong>{movement.productName}</strong>{#if movement.sku}<small
										>{movement.sku}</small
									>{/if}</td
							>
							<td class="muted">{movement.fromName || '—'}</td>
							<td class="muted">{movement.toName || '—'}</td>
							<td class="quantity-col"
								><strong>{movement.quantity}</strong> <span class="muted">{movement.unit}</span></td
							>
							<td class="note-cell">{movement.note || '—'}</td>
						</tr>
					{:else}
						<tr
							><td colspan="7" class="no-results"
								>No hay movimientos que coincidan con los filtros.</td
							></tr
						>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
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
	.export {
		display: inline-flex;
		min-height: 36px;
		align-items: center;
		gap: 0.4rem;
		padding: 0.45rem 0.75rem;
		border: 1px solid #d5d2d9;
		border-radius: 4px;
		background: #fff;
		color: #514d57;
		font: inherit;
		font-size: 0.78rem;
		font-weight: 600;
		cursor: pointer;
		white-space: nowrap;
	}
	.export:hover {
		border-color: #a9889f;
		color: var(--accent);
	}
	.export span {
		font-size: 1rem;
	}
	.history-panel {
		padding: 1rem;
		border: 1px solid var(--line);
		border-radius: 5px;
		background: #fff;
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 0.55rem;
		padding-bottom: 0.85rem;
		border-bottom: 1px solid #efedf0;
	}
	label {
		display: grid;
		flex: 1 1 8rem;
		gap: 0.25rem;
		color: #6f6b75;
		font-size: 0.68rem;
		font-weight: 600;
	}
	.search-field {
		position: relative;
		flex-basis: 14rem;
	}
	.search-field > span {
		position: absolute;
		top: 50%;
		left: 0.55rem;
		color: #898590;
		font-size: 1.2rem;
		transform: translateY(-55%);
	}
	input,
	select {
		width: 100%;
		min-width: 0;
		height: 35px;
		padding: 0.4rem 0.55rem;
		border: 1px solid #d5d2d9;
		border-radius: 4px;
		background: #fff;
		color: var(--ink);
		font: inherit;
		font-size: 0.75rem;
	}
	.search-field input {
		padding-left: 1.8rem;
	}
	.table-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.75rem 0 0.55rem;
	}
	.table-toolbar p {
		margin: 0;
		color: var(--muted);
		font-size: 0.76rem;
	}
	.table-toolbar strong {
		color: var(--ink);
	}
	.table-toolbar > span {
		color: #908c95;
		font-size: 0.68rem;
	}
	.table-wrap {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		border: 0;
		background: #fff;
		font-size: 0.75rem;
	}
	th,
	td {
		padding: 0.65rem 0.6rem;
		border: 0;
		border-bottom: 1px solid #efedf0;
		text-align: left;
		line-height: 1.35;
		vertical-align: middle;
	}
	th {
		background: #f8f7f9;
		color: #6f6b75;
		font-size: 0.67rem;
		font-weight: 650;
		white-space: nowrap;
	}
	td strong {
		font-weight: 600;
	}
	td small {
		display: block;
		margin-top: 0.15rem;
		color: #8b8791;
		font-size: 0.67rem;
	}
	.quantity-col {
		text-align: right;
		white-space: nowrap;
	}
	.quantity-col strong {
		font-variant-numeric: tabular-nums;
	}
	.muted {
		color: #85818b;
	}
	.date-cell {
		color: #5f5b65;
		white-space: nowrap;
	}
	.type-badge {
		display: inline-block;
		padding: 0.2rem 0.4rem;
		border-radius: 3px;
		background: #f2eaf1;
		color: #714b67;
		font-size: 0.67rem;
		font-weight: 650;
	}
	.type-badge.incoming {
		background: #e9f4ec;
		color: #35734a;
	}
	.type-badge.outgoing {
		background: #fcefed;
		color: #a2463f;
	}
	.note-cell {
		max-width: 180px;
		color: #6f6b75;
	}
	.no-results {
		padding: 1.4rem;
		color: var(--muted);
		text-align: center;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
	@media (max-width: 700px) {
		.page-title {
			align-items: flex-start;
			flex-direction: column;
		}
		.export {
			align-self: stretch;
			justify-content: center;
		}
		.history-panel {
			padding: 0.7rem;
		}
		.filters {
			align-items: stretch;
		}
		label,
		.search-field {
			flex-basis: calc(50% - 0.3rem);
		}
		.search-field {
			flex-basis: 100%;
		}
		.table-toolbar {
			align-items: flex-start;
			flex-direction: column;
			gap: 0.25rem;
		}
	}
</style>
