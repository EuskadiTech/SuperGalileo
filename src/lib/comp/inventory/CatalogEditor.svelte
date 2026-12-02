<script>
	import { getContext } from 'svelte';
	import InventoryNav from './InventoryNav.svelte';
	const inventory = getContext('inventory');
	const singular = $derived(
		{ product: 'producto', location: 'ubicación', category: 'categoría' }[inventory.kind]
	);
</script>

<svelte:head><title>{inventory.entityTitle} · Catálogo</title></svelte:head>
<main class="inventory-page">
	<InventoryNav current="catalog" />
	<header class="page-title">
		<div>
			<p class="eyebrow">CONFIGURACIÓN</p>
			<h2>Catálogo de {inventory.entityTitle.toLocaleLowerCase()}</h2>
			<p>Organiza los datos maestros que utiliza tu inventario.</p>
		</div>
	</header>
	<nav class="catalog-nav" aria-label="Tipos de catálogo">
		<a
			href="/inventory/catalog/products"
			aria-current={inventory.kind === 'product' ? 'page' : undefined}
			class:active={inventory.kind === 'product'}
			>Productos <span>{inventory.products.length}</span></a
		>
		<a
			href="/inventory/catalog/locations"
			aria-current={inventory.kind === 'location' ? 'page' : undefined}
			class:active={inventory.kind === 'location'}
			>Ubicaciones <span>{inventory.locations.length}</span></a
		>
		<a
			href="/inventory/catalog/categories"
			aria-current={inventory.kind === 'category' ? 'page' : undefined}
			class:active={inventory.kind === 'category'}
			>Categorías <span>{inventory.categories.length}</span></a
		>
	</nav>
	<div class="catalog-layout">
		<form onsubmit={inventory.submitEntity}>
			<fieldset disabled={inventory.busy}>
				<legend>{inventory.editing ? `Editar ${singular}` : `Nuevo ${singular}`}</legend>
				<label>Nombre<input required bind:value={inventory.name} autocomplete="off" /></label>
				{#if inventory.kind === 'product'}
					<div class="product-fields">
						<label>Referencia<input bind:value={inventory.sku} autocomplete="off" /></label>
						<label
							>Unidad<input required bind:value={inventory.unit} placeholder="ud, kg, l…" /></label
						>
					</div>
					<label
						>Categoría<select bind:value={inventory.categoryId}
							><option value="">Sin categoría</option
							>{#each inventory.categories.filter((category) => !category.archived || category._id === inventory.categoryId) as category (category._id)}<option
									value={category._id}>{category.name}</option
								>{/each}</select
						></label
					>
				{/if}
				<div class="form-actions">
					<button class="primary" type="submit"
						>{inventory.busy
							? 'Guardando…'
							: inventory.editing
								? 'Guardar cambios'
								: `Crear ${singular}`}</button
					>{#if inventory.editing}<button type="button" onclick={inventory.resetEntity}
							>Cancelar edición</button
						>{/if}
				</div>
			</fieldset>
		</form>
		<section class="records" aria-labelledby="records-heading">
			<div class="list-heading">
				<div>
					<h3 id="records-heading">{inventory.entityTitle} registrados</h3>
					<p>Activos y archivados</p>
				</div>
				<span>{inventory.entities.length}</span>
			</div>
			<ul>
				{#each inventory.entities as entity (entity._id)}
					<li>
						<div class="record-info">
							<strong>{entity.name}</strong>{#if entity.kind === 'product'}<span
									>{entity.sku || 'Sin referencia'} · {entity.unit}{#if entity.categoryId}
										{' · '}{inventory.titleOf(entity.categoryId)}{/if}</span
								>{/if}{#if entity.archived}<span class="archived">Archivado</span>{/if}
						</div>
						<div class="record-actions">
							<button type="button" disabled={inventory.busy} onclick={() => inventory.edit(entity)}
								>Editar</button
							><button
								type="button"
								disabled={inventory.busy}
								onclick={() => inventory.archive(entity)}
								>{entity.archived ? 'Restaurar' : 'Archivar'}</button
							>
						</div>
					</li>
				{:else}<li class="empty">
						Todavía no hay {inventory.entityTitle.toLocaleLowerCase()}. Crea el primer registro con
						el formulario.
					</li>{/each}
			</ul>
		</section>
	</div>
</main>

<style>
	.inventory-page {
		color: var(--ink);
	}
	.page-title {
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
	.catalog-nav {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		margin: 0 0 1rem;
		border-bottom: 1px solid var(--line);
	}
	.catalog-nav a {
		display: inline-flex;
		min-height: 39px;
		align-items: center;
		gap: 0.45rem;
		padding: 0.45rem 0.7rem;
		border-bottom: 2px solid transparent;
		color: #6f6b75;
		font-size: 0.78rem;
		font-weight: 550;
		text-decoration: none;
	}
	.catalog-nav a span {
		padding: 0.1rem 0.35rem;
		border-radius: 8px;
		background: #f0eef1;
		color: #77727d;
		font-size: 0.65rem;
	}
	.catalog-nav a:hover,
	.catalog-nav a.active {
		border-bottom-color: var(--accent);
		color: var(--accent);
	}
	.catalog-nav a.active span {
		background: #f2eaf1;
		color: var(--accent);
	}
	.catalog-layout {
		display: grid;
		grid-template-columns: minmax(250px, 0.78fr) minmax(0, 1.5fr);
		align-items: start;
		gap: 1rem;
	}
	form,
	.records {
		min-width: 0;
		padding: 1rem;
		border: 1px solid var(--line);
		border-radius: 5px;
		background: #fff;
	}
	fieldset {
		display: grid;
		gap: 0.75rem;
		min-width: 0;
		border: 0;
		padding: 0;
	}
	legend {
		margin-bottom: 0.15rem;
		color: var(--ink);
		font-size: 0.9rem;
		font-weight: 650;
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		margin: 0;
		color: #4d4953;
		font-size: 0.73rem;
		font-weight: 600;
	}
	input,
	select {
		width: 100%;
		min-height: 36px;
		padding: 0.45rem 0.6rem;
		border: 1px solid #d5d2d9;
		border-radius: 4px;
		background: #fff;
		color: var(--ink);
		font: inherit;
		font-size: 0.78rem;
	}
	.product-fields {
		display: grid;
		grid-template-columns: 2fr 1fr;
		gap: 0.7rem;
	}
	.form-actions,
	.record-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	button {
		min-height: 33px;
		padding: 0.4rem 0.65rem;
		border: 1px solid #d5d2d9;
		border-radius: 4px;
		background: #fff;
		color: #514d57;
		font: inherit;
		font-size: 0.74rem;
		font-weight: 600;
		cursor: pointer;
	}
	button.primary {
		border-color: var(--accent);
		background: var(--accent);
		color: #fff;
	}
	button.primary:hover {
		background: var(--accent-dark);
	}
	button:disabled {
		opacity: 0.6;
		cursor: wait;
	}
	.list-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		margin-bottom: 0.65rem;
	}
	h3 {
		margin: 0;
		color: var(--ink);
		font-size: 0.88rem;
		font-weight: 650;
		text-align: left;
	}
	.list-heading p {
		margin: 0.15rem 0 0;
		color: var(--muted);
		font-size: 0.68rem;
	}
	.list-heading > span {
		min-width: 1.8rem;
		padding: 0.15rem 0.4rem;
		border-radius: 10px;
		background: #f2eaf1;
		color: var(--accent);
		text-align: center;
		font-size: 0.7rem;
		font-weight: 650;
	}
	ul {
		padding: 0;
		border-top: 1px solid #efedf0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.8rem;
		padding: 0.65rem 0;
		border-bottom: 1px solid #efedf0;
	}
	.record-info {
		display: grid;
		min-width: 0;
		gap: 0.18rem;
	}
	.record-info strong {
		overflow-wrap: anywhere;
		color: var(--ink);
		font-size: 0.78rem;
		font-weight: 600;
	}
	.record-info span {
		color: var(--muted);
		font-size: 0.68rem;
		line-height: 1.35;
	}
	.record-info .archived {
		color: #9b4a45;
		font-weight: 600;
	}
	.empty {
		color: var(--muted);
		font-size: 0.78rem;
		line-height: 1.45;
	}
	:global(.catalog-layout :is(a, button, input, select):focus-visible) {
		outline: 3px solid #d5a545;
		outline-offset: 2px;
	}
	@media (max-width: 760px) {
		.catalog-layout {
			grid-template-columns: 1fr;
		}
	}
	@media (max-width: 560px) {
		.product-fields {
			grid-template-columns: 1fr;
			gap: 0.75rem;
		}
		li {
			align-items: flex-start;
			flex-direction: column;
		}
		.record-actions {
			width: 100%;
		}
		.record-actions button {
			flex: 1;
		}
	}
</style>
