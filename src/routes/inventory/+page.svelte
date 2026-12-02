<script>
	import { getContext } from 'svelte';
	import InventoryNav from '$lib/comp/inventory/InventoryNav.svelte';

	const inventory = getContext('inventory');
	const stock = (productId, locationId) =>
		inventory.stockAt(inventory.records, productId, locationId);
	const activeProducts = $derived(inventory.products.filter((product) => !product.archived));
	const activeLocations = $derived(inventory.locations.filter((location) => !location.archived));
	const totalOnHand = $derived(
		activeProducts.reduce(
			(total, product) =>
				total +
				activeLocations.reduce(
					(locationTotal, location) => locationTotal + stock(product._id, location._id),
					0
				),
			0
		)
	);
</script>

<svelte:head><title>Resumen de inventario · SuperGalileo</title></svelte:head>

<main class="inventory-page">
	<InventoryNav current="stock" />

	<section class="welcome-row">
		<div>
			<p class="eyebrow">PANEL DE CONTROL</p>
			<h2>Resumen del inventario</h2>
			<p class="subtitle">Una vista rápida de tus existencias y actividad reciente.</p>
		</div>
	</section>

	<section class="stats" aria-label="Indicadores del inventario">
		<article class="stat-card">
			<span class="stat-icon products-icon" aria-hidden="true">PR</span>
			<div>
				<span class="stat-label">Productos activos</span><strong>{activeProducts.length}</strong>
			</div>
			<a href="/inventory/catalog/products" aria-label="Ver productos">›</a>
		</article>
		<article class="stat-card">
			<span class="stat-icon locations-icon" aria-hidden="true">UB</span>
			<div>
				<span class="stat-label">Ubicaciones</span><strong>{activeLocations.length}</strong>
			</div>
			<a href="/inventory/catalog/locations" aria-label="Ver ubicaciones">›</a>
		</article>
		<article class="stat-card">
			<span class="stat-icon categories-icon" aria-hidden="true">CA</span>
			<div>
				<span class="stat-label">Categorías</span><strong
					>{inventory.categories.filter((c) => !c.archived).length}</strong
				>
			</div>
			<a href="/inventory/catalog/categories" aria-label="Ver categorías">›</a>
		</article>
		<article class="stat-card">
			<span class="stat-icon stock-icon" aria-hidden="true">ST</span>
			<div>
				<span class="stat-label">Unidades en stock</span><strong
					>{totalOnHand.toLocaleString('es')}</strong
				>
			</div>
			<span class="stat-unit">total</span>
		</article>
	</section>

	<section class="operations" aria-labelledby="operations-title">
		<div class="section-title">
			<div>
				<h3 id="operations-title">Operaciones</h3>
				<p>Registra movimientos de mercancía</p>
			</div>
		</div>
		<div class="operation-grid">
			<a
				class="operation-card receipt"
				href="/inventory/movement"
				onclick={() => (inventory.type = 'in')}
			>
				<span class="operation-symbol" aria-hidden="true">IN</span>
				<span class="operation-copy"
					><strong>Recepciones</strong><small>Registrar una entrada</small></span
				>
				<span class="operation-arrow" aria-hidden="true">›</span>
			</a>
			<a
				class="operation-card delivery"
				href="/inventory/movement"
				onclick={() => (inventory.type = 'out')}
			>
				<span class="operation-symbol" aria-hidden="true">OUT</span>
				<span class="operation-copy"
					><strong>Entregas</strong><small>Registrar una salida</small></span
				>
				<span class="operation-arrow" aria-hidden="true">›</span>
			</a>
			<a
				class="operation-card transfer"
				href="/inventory/movement"
				onclick={() => (inventory.type = 'transfer')}
			>
				<span class="operation-symbol" aria-hidden="true">TR</span>
				<span class="operation-copy"
					><strong>Traslados internos</strong><small>Mover entre ubicaciones</small></span
				>
				<span class="operation-arrow" aria-hidden="true">›</span>
			</a>
		</div>
	</section>

	<section class="stock-section" aria-labelledby="stock-title">
		<div class="section-title stock-title">
			<div>
				<h3 id="stock-title">Existencias por ubicación</h3>
				<p>Consulta las cantidades disponibles en cada ubicación.</p>
			</div>
			<a href="/inventory/history">Ver historial <span aria-hidden="true">›</span></a>
		</div>
		<div class="filters" role="search">
			<label class="search-field"
				><span aria-hidden="true">⌕</span><input
					bind:value={inventory.search}
					aria-label="Buscar producto"
					placeholder="Buscar por producto o referencia…"
				/></label
			>
			<label class="filter-field"
				><span>Ubicación</span><select bind:value={inventory.locationFilter}
					><option value="">Todas las ubicaciones</option
					>{#each inventory.locations as location (location._id)}<option value={location._id}
							>{location.name}{location.archived ? ' (archivada)' : ''}</option
						>{/each}</select
				></label
			>
			<label class="filter-field"
				><span>Categoría</span><select bind:value={inventory.categoryFilter}
					><option value="">Todas las categorías</option
					>{#each inventory.categories as category (category._id)}<option value={category._id}
							>{category.name}</option
						>{/each}</select
				></label
			>
		</div>
		{#if !inventory.products.length || !inventory.locations.length}
			<div class="empty-state">
				<strong>Prepara tu almacén</strong>
				<p>Añade al menos un producto y una ubicación para empezar a controlar existencias.</p>
				<a href="/inventory/catalog/products">Configurar catálogo</a>
			</div>
		{:else}
			<div class="table-wrap">
				<table>
					<caption class="sr-only">Existencias de cada producto en cada ubicación</caption>
					<thead
						><tr
							><th scope="col">Producto</th><th scope="col">Referencia</th><th scope="col"
								>Categoría</th
							><th scope="col">Ubicación</th><th scope="col" class="quantity-col">En mano</th></tr
						></thead
					>
					<tbody>
						{#if inventory.visibleProducts.length}
							{#each inventory.visibleProducts as product (product._id)}
								{#each inventory.locations.filter((location) => !inventory.locationFilter || location._id === inventory.locationFilter) as location (location._id)}
									<tr>
										<td
											><strong>{product.name}</strong>{#if product.archived}<span
													class="archived-tag">Archivado</span
												>{/if}</td
										>
										<td class="muted">{product.sku || '—'}</td>
										<td class="muted">{inventory.titleOf(product.categoryId)}</td>
										<td><span class="location-dot" aria-hidden="true"></span>{location.name}</td>
										<td class="quantity-col"
											><strong class:negative={stock(product._id, location._id) < 0}
												>{stock(product._id, location._id)}</strong
											> <span class="muted">{product.unit}</span></td
										>
									</tr>
								{/each}
							{/each}
						{:else}
							<tr
								><td colspan="5" class="no-results"
									>No hay productos que coincidan con los filtros.</td
								></tr
							>
						{/if}
					</tbody>
				</table>
			</div>
		{/if}
	</section>
</main>

<style>
	.inventory-page {
		color: var(--ink);
	}
	.welcome-row,
	.section-title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}
	.welcome-row {
		margin: 0 0 1.15rem;
	}
	.eyebrow {
		margin: 0 0 0.25rem;
		color: var(--accent);
		font-size: 0.65rem;
		font-weight: 750;
		letter-spacing: 0.11em;
	}
	h2,
	h3 {
		margin: 0;
		color: var(--ink);
		text-align: left;
	}
	h2 {
		font-size: 1.28rem;
		font-weight: 650;
		letter-spacing: -0.025em;
		line-height: 1.3;
	}
	h3 {
		font-size: 1rem;
		font-weight: 650;
		line-height: 1.3;
	}
	.subtitle,
	.section-title p {
		margin: 0.25rem 0 0;
		color: var(--muted);
		font-size: 0.84rem;
		line-height: 1.45;
	}
	.stats {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.8rem;
		margin-bottom: 1.25rem;
	}
	.stat-card {
		display: flex;
		min-height: 90px;
		align-items: center;
		gap: 0.75rem;
		padding: 0.9rem 1rem;
		border: 1px solid var(--line);
		border-radius: 5px;
		background: var(--surface);
	}
	.stat-icon {
		display: grid;
		width: 38px;
		height: 38px;
		flex: 0 0 38px;
		place-items: center;
		border-radius: 5px;
		font-size: 0.65rem;
		font-weight: 750;
	}
	.products-icon {
		background: #f2eaf1;
		color: #714b67;
	}
	.locations-icon {
		background: #e9f1fb;
		color: #426b9d;
	}
	.categories-icon {
		background: #fff3df;
		color: #9c6a1e;
	}
	.stock-icon {
		background: #e8f4ec;
		color: #3e7954;
	}
	.stat-card > div {
		display: grid;
		min-width: 0;
		gap: 0.15rem;
	}
	.stat-label {
		color: var(--muted);
		font-size: 0.76rem;
	}
	.stat-card strong {
		color: var(--ink);
		font-size: 1.3rem;
		font-weight: 650;
		line-height: 1.1;
		font-variant-numeric: tabular-nums;
	}
	.stat-card > a {
		margin-left: auto;
		color: #8d8993;
		font-size: 1.5rem;
		text-decoration: none;
	}
	.stat-unit {
		margin-left: auto;
		color: #97939d;
		font-size: 0.7rem;
	}
	.operations,
	.stock-section {
		margin: 0 0 1.15rem;
		padding: 1rem;
		border: 1px solid var(--line);
		border-radius: 5px;
		background: var(--surface);
	}
	.section-title {
		margin-bottom: 0.85rem;
	}
	.operation-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.65rem;
	}
	.operation-card {
		display: flex;
		min-height: 68px;
		align-items: center;
		gap: 0.7rem;
		padding: 0.65rem 0.75rem;
		border: 1px solid var(--line);
		border-radius: 4px;
		color: var(--ink);
		text-decoration: none;
		transition:
			border-color 0.15s,
			background 0.15s;
	}
	.operation-card:hover {
		border-color: #c8b7c4;
		background: #fcf9fb;
	}
	.operation-symbol {
		display: grid;
		width: 37px;
		height: 37px;
		flex: 0 0 37px;
		place-items: center;
		border-radius: 4px;
		background: #f2eaf1;
		color: #714b67;
		font-size: 0.63rem;
		font-weight: 750;
	}
	.delivery .operation-symbol {
		background: #e9f1fb;
		color: #426b9d;
	}
	.transfer .operation-symbol {
		background: #fff3df;
		color: #9c6a1e;
	}
	.operation-copy {
		display: grid;
		min-width: 0;
		gap: 0.18rem;
	}
	.operation-copy strong {
		font-size: 0.82rem;
		font-weight: 650;
	}
	.operation-copy small {
		color: var(--muted);
		font-size: 0.72rem;
	}
	.operation-arrow {
		margin-left: auto;
		color: #96919c;
		font-size: 1.35rem;
	}
	.stock-title {
		margin-bottom: 0.8rem;
	}
	.stock-title > a {
		color: var(--accent);
		font-size: 0.79rem;
		font-weight: 600;
		text-decoration: none;
		white-space: nowrap;
	}
	.stock-title > a:hover {
		text-decoration: underline;
	}
	.filters {
		display: flex;
		align-items: end;
		gap: 0.55rem;
		margin-bottom: 0.75rem;
	}
	.search-field {
		position: relative;
		display: flex;
		flex: 1 1 17rem;
		align-items: center;
	}
	.search-field > span {
		position: absolute;
		left: 0.65rem;
		color: #898590;
		font-size: 1.3rem;
	}
	input,
	select {
		min-width: 0;
		height: 36px;
		padding: 0.45rem 0.65rem;
		border: 1px solid #d5d2d9;
		border-radius: 4px;
		background: #fff;
		color: var(--ink);
		font: inherit;
		font-size: 0.79rem;
	}
	.search-field input {
		width: 100%;
		padding-left: 2rem;
	}
	.filter-field {
		display: grid;
		flex: 0 1 12rem;
		gap: 0.22rem;
		color: var(--muted);
		font-size: 0.68rem;
	}
	.filter-field select {
		width: 100%;
	}
	.table-wrap {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		border: 0;
		background: #fff;
		font-size: 0.8rem;
	}
	th,
	td {
		padding: 0.65rem 0.7rem;
		border: 0;
		border-bottom: 1px solid #eeeef0;
		text-align: left;
		line-height: 1.35;
	}
	th {
		background: #f8f7f9;
		color: #6c6872;
		font-size: 0.69rem;
		font-weight: 650;
		white-space: nowrap;
	}
	td strong {
		font-weight: 600;
	}
	.quantity-col {
		text-align: right;
	}
	.quantity-col strong {
		font-variant-numeric: tabular-nums;
	}
	.muted {
		color: #85818b;
	}
	.location-dot {
		display: inline-block;
		width: 7px;
		height: 7px;
		margin-right: 0.35rem;
		border-radius: 50%;
		background: #9a7890;
		vertical-align: 1px;
	}
	.archived-tag {
		margin-left: 0.45rem;
		padding: 0.15rem 0.35rem;
		border-radius: 3px;
		background: #f2f1f3;
		color: #77727d;
		font-size: 0.65rem;
	}
	.negative {
		color: #bc423a;
	}
	.no-results {
		padding: 1.25rem;
		color: var(--muted);
		text-align: center;
	}
	.empty-state {
		display: grid;
		justify-items: center;
		gap: 0.4rem;
		padding: 1.7rem 1rem;
		border: 1px dashed #d9d5dd;
		border-radius: 4px;
		text-align: center;
	}
	.empty-state strong {
		font-size: 0.95rem;
	}
	.empty-state p {
		margin: 0;
		color: var(--muted);
		font-size: 0.82rem;
	}
	.empty-state a {
		margin-top: 0.3rem;
		color: var(--accent);
		font-size: 0.82rem;
		font-weight: 650;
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
	@media (max-width: 850px) {
		.stats {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.operation-grid {
			grid-template-columns: 1fr;
		}
	}
	@media (max-width: 600px) {
		.welcome-row {
			align-items: flex-start;
			flex-direction: column;
		}
		.operations,
		.stock-section {
			padding: 0.75rem;
		}
		.filters {
			align-items: stretch;
			flex-direction: column;
		}
		.search-field,
		.filter-field {
			flex-basis: auto;
		}
		.filter-field {
			grid-template-columns: 5rem 1fr;
			align-items: center;
		}
		.stats {
			gap: 0.55rem;
		}
		.stat-card {
			gap: 0.5rem;
			padding: 0.7rem;
		}
		.stat-icon {
			width: 31px;
			height: 31px;
			flex-basis: 31px;
			font-size: 0.58rem;
		}
	}
</style>
