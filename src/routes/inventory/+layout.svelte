<script>
	import { page } from '$app/state';
	let { children } = $props();
	import { onMount } from 'svelte';
	import { getActiveDb } from '$lib/db';
	import { readInventory, stockAt, createMovement, saveEntity, movementCsv } from '$lib/inventory';

	let db = $state(null);
	let records = $state([]);
	let error = $state('');
	let notice = $state('');
	let busy = $state(false);
	let loading = $state(true);
	let tab = $derived(({ '/inventory': 'stock', '/inventory/': 'stock', '/inventory/movement': 'movement', '/inventory/history': 'history', '/inventory/catalog': 'catalog' })[page.url.pathname] || 'stock');
	let kind = $state('product');
	let editing = $state(null);
	let name = $state('');
	let sku = $state('');
	let unit = $state('ud');
	let categoryId = $state('');
	let productId = $state('');
	let type = $state('in');
	let fromId = $state('');
	let toId = $state('');
	let quantity = $state('');
	let note = $state('');
	let search = $state('');
	let locationFilter = $state('');
	let categoryFilter = $state('');
	let since = $state('');
	let until = $state('');
	let feed;
	let generation = 0;
	let readVersion = 0;
	const labels = { in: 'Entrada', out: 'Salida', transfer: 'Traslado' };
	let products = $derived(records.filter((r) => r.kind === 'product'));
	let locations = $derived(records.filter((r) => r.kind === 'location'));
	let categories = $derived(records.filter((r) => r.kind === 'category'));
	let movements = $derived(
		records
			.filter((r) => r.kind === 'movement')
			.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
	);
	let visibleProducts = $derived(
		products.filter(
			(p) =>
				(!categoryFilter || p.categoryId === categoryFilter) &&
				`${p.name} ${p.sku}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())
		)
	);
	let history = $derived(
		movements.filter(
			(m) =>
				(!locationFilter || m.fromId === locationFilter || m.toId === locationFilter) &&
				(!categoryFilter || m.categoryId === categoryFilter) &&
				`${m.productName} ${m.sku} ${m.note}`
					.toLocaleLowerCase()
					.includes(search.toLocaleLowerCase()) &&
				(!since || m.createdAt.slice(0, 10) >= since) &&
				(!until || m.createdAt.slice(0, 10) <= until)
		)
	);
	let entities = $derived(records.filter((r) => r.kind === kind));
	const titleOf = (id) => records.find((r) => r._id === id)?.name || 'Sin categoría';

	function resetEntity() {
		editing = null;
		name = '';
		sku = '';
		unit = 'ud';
		categoryId = '';
	}
	async function connect() {
		const version = ++generation;
		feed?.cancel();
		records = [];
		db = null;
		error = '';
		notice = '';
		loading = true;
		resetEntity();
		productId = '';
		fromId = '';
		toId = '';
		locationFilter = '';
		categoryFilter = '';
		try {
			const instance = getActiveDb();
			if (!instance) return;
			db = instance;
			feed = instance
				.changes({ since: 'now', live: true })
				.on('change', ({ id }) => {
					if (id.startsWith('inventory:')) refresh(instance, version);
				})
				.on('error', (e) => {
					if (version === generation) error = `Error de actualización: ${e.message}`;
				});
			await refresh(instance, version);
		} catch (e) {
			if (version === generation) error = e.message;
		} finally {
			if (version === generation) loading = false;
		}
	}
	async function refresh(instance = db, version = generation) {
		const request = ++readVersion;
		try {
			const data = await readInventory(instance);
			if (version === generation && request === readVersion) records = data;
		} catch (e) {
			if (version === generation) error = e.message;
		}
	}
	async function persist(action) {
		if (busy || !db) return;
		busy = true;
		error = '';
		notice = '';
		const instance = db,
			version = generation;
		try {
			const fresh = await readInventory(instance);
			if (version !== generation) return;
			const doc = action(fresh);
			await instance.put(doc);
			if (version !== generation) return;
			notice = 'Guardado.';
			await refresh(instance, version);
			return true;
		} catch (e) {
			if (version === generation)
				error =
					e.status === 409 ? 'El registro ha cambiado. Recarga y vuelve a intentarlo.' : e.message;
		} finally {
			busy = false;
		}
	}
	async function submitEntity(event) {
		event.preventDefault();
		if (await persist((fresh) => saveEntity({ kind, name, sku, unit, categoryId }, fresh, editing)))
			resetEntity();
	}
	async function submitMovement(event) {
		event.preventDefault();
		if (
			await persist((fresh) =>
				createMovement({ productId, type, fromId, toId, quantity, note }, fresh)
			)
		) {
			quantity = '';
			note = '';
		}
	}
	function edit(entity) {
		editing = entity;
		name = entity.name;
		sku = entity.sku || '';
		unit = entity.unit || 'ud';
		categoryId = entity.categoryId || '';
	}
	function archive(entity) {
		persist((fresh) => {
			if (entity.archived) saveEntity(entity, fresh, entity);
			if (!entity.archived && (entity.kind === 'product' || entity.kind === 'location')) {
				const nonzero =
					entity.kind === 'product'
						? fresh
								.filter((r) => r.kind === 'location')
								.some((l) => stockAt(fresh, entity._id, l._id) !== 0)
						: fresh
								.filter((r) => r.kind === 'product')
								.some((p) => stockAt(fresh, p._id, entity._id) !== 0);
				if (nonzero) throw new Error('Vacía las existencias antes de archivar.');
			}
			return { ...entity, archived: !entity.archived };
		});
	}
	function exportCsv() {
		const url = URL.createObjectURL(
			new Blob([movementCsv(history)], { type: 'text/csv;charset=utf-8' })
		);
		const link = document.createElement('a');
		link.href = url;
		link.download = 'inventario-movimientos.csv';
		link.click();
		URL.revokeObjectURL(url);
	}
	onMount(() => {
		connect();
		window.addEventListener('database-changed', connect);
		window.addEventListener('database-updated', connect);
		return () => {
			generation++;
			feed?.cancel();
			window.removeEventListener('database-changed', connect);
			window.removeEventListener('database-updated', connect);
		};
	});
</script>

<svelte:head><title>Almacén e inventario · SuperGalileo</title></svelte:head>
<div class="inventory">
	<header>
		<a href="/">← Inicio</a>
		<h1>Almacén e inventario</h1>
	</header>
	{#if error}<p role="alert" class="error">{error}</p>{/if}
	{#if notice}<p role="status">{notice}</p>{/if}
	{#if loading}<p>Cargando inventario…</p>
	{:else if !db}<p>Conecta una base de datos para usar el almacén.</p>
		<a href="/settings/database">Configurar base de datos</a>
	{:else}
		<nav aria-label="Páginas del almacén">
			{#each [['stock', 'Existencias', '/inventory'], ['movement', 'Registrar movimiento', '/inventory/movement'], ['history', 'Historial', '/inventory/history'], ['catalog', 'Catálogo', '/inventory/catalog']] as [value, label, href] (value)}
				<a class="nav-link" class:active={tab === value} aria-current={tab === value ? 'page' : undefined} {href}>{label}</a>
			{/each}
		</nav>
		{#if tab === 'stock' || tab === 'history'}
			<div class="filters">
				<label>Buscar<input bind:value={search} placeholder="Producto o referencia" /></label>
				<label
					>Ubicación<select bind:value={locationFilter}
						><option value="">Todas</option>{#each locations as l (l._id)}<option value={l._id}
								>{l.name}{l.archived ? ' (archivada)' : ''}</option
							>{/each}</select
					></label
				>
				<label
					>Categoría<select bind:value={categoryFilter}
						><option value="">Todas</option>{#each categories as c (c._id)}<option value={c._id}
								>{c.name}</option
							>{/each}</select
					></label
				>
			</div>
		{/if}
		{#if tab === 'stock'}
			<h2>Existencias por ubicación</h2>
			{#if !products.length || !locations.length}<p>
					Crea productos y ubicaciones en Catálogo y registra una entrada para añadir existencias.
				</p>{/if}
			<div class="table">
				<table>
					<thead
						><tr
							><th>Producto</th><th>Referencia</th><th>Categoría</th><th>Ubicación</th><th
								>Existencias</th
							></tr
						></thead
					><tbody>
						{#each visibleProducts as p (p._id)}{#each locations.filter((l) => !locationFilter || l._id === locationFilter) as l (l._id)}
								<tr
									><td>{p.name}{p.archived ? ' (archivado)' : ''}</td><td>{p.sku}</td><td
										>{titleOf(p.categoryId)}</td
									><td>{l.name}</td><td class:negative={stockAt(records, p._id, l._id) < 0}
										>{stockAt(records, p._id, l._id)} {p.unit}</td
									></tr
								>
							{/each}{/each}
					</tbody>
				</table>
			</div>
		{:else if tab === 'movement'}
			<h2>Registrar movimiento</h2>
			<p>
				Las existencias iniciales se registran como entradas. Para corregir una operación, registra
				el movimiento contrario e indica el motivo.
			</p>
			<form onsubmit={submitMovement}>
				<fieldset disabled={busy}>
					<label
						>Producto<select required bind:value={productId}
							><option value="">Seleccionar</option
							>{#each products.filter((p) => !p.archived) as p (p._id)}<option value={p._id}
									>{p.name} · {p.unit}</option
								>{/each}</select
						></label
					>
					<label
						>Tipo<select bind:value={type}
							>{#each Object.entries(labels) as [value, label] (value)}<option {value}
									>{label}</option
								>{/each}</select
						></label
					>
					{#if type !== 'in'}<label
							>Origen<select required bind:value={fromId}
								><option value="">Seleccionar</option
								>{#each locations.filter((l) => !l.archived) as l (l._id)}<option value={l._id}
										>{l.name}</option
									>{/each}</select
							></label
						>{/if}
					{#if type !== 'out'}<label
							>Destino<select required bind:value={toId}
								><option value="">Seleccionar</option
								>{#each locations.filter((l) => !l.archived) as l (l._id)}<option value={l._id}
										>{l.name}</option
									>{/each}</select
							></label
						>{/if}
					{#if productId && fromId && type !== 'in'}<p>
							Disponible en origen: {stockAt(records, productId, fromId)}
							{products.find((p) => p._id === productId)?.unit}
						</p>{/if}
					<label
						>Cantidad<input
							required
							type="number"
							min="0.000001"
							max="1000000000"
							step="0.000001"
							bind:value={quantity}
						/></label
					>
					<label>Motivo o referencia<textarea bind:value={note}></textarea></label>
					<button type="submit">{busy ? 'Guardando…' : 'Registrar movimiento'}</button>
				</fieldset>
			</form>
			<p>
				La sincronización entre dispositivos no bloquea salidas simultáneas. Coordina las salidas
				desde un único terminal; revisa cualquier saldo negativo tras sincronizar.
			</p>
		{:else if tab === 'history'}
			<h2>Historial de movimientos</h2>
			<div class="filters">
				<label>Desde (UTC)<input type="date" bind:value={since} /></label><label
					>Hasta (UTC)<input type="date" bind:value={until} /></label
				><button onclick={exportCsv}>Exportar CSV</button>
			</div>
			<p>
				{history.length} movimientos. El CSV incluye categoría, unidad, origen, destino y motivo para
				analíticas.
			</p>
			<div class="table">
				<table>
					<thead
						><tr
							><th>Fecha</th><th>Tipo</th><th>Producto</th><th>Origen</th><th>Destino</th><th
								>Cantidad</th
							><th>Motivo</th></tr
						></thead
					><tbody>
						{#each history as m (m._id)}<tr
								><td>{new Date(m.createdAt).toLocaleString('es')}</td><td>{labels[m.type]}</td><td
									>{m.productName}</td
								><td>{m.fromName || '—'}</td><td>{m.toName || '—'}</td><td>{m.quantity} {m.unit}</td
								><td>{m.note}</td></tr
							>{:else}<tr><td colspan="7">No hay movimientos con estos filtros.</td></tr>{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<h2>Catálogo</h2>
			<label
				>Gestionar<select bind:value={kind} onchange={resetEntity} disabled={busy}
					><option value="product">Productos</option><option value="location">Ubicaciones</option
					><option value="category">Categorías</option></select
				></label
			>
			<form onsubmit={submitEntity}>
				<fieldset disabled={busy}>
					<legend>{editing ? 'Editar registro' : 'Nuevo registro'}</legend>
					<label>Nombre<input required bind:value={name} /></label>
					{#if kind === 'product'}
						<label>Referencia<input bind:value={sku} /></label><label
							>Unidad<input required bind:value={unit} placeholder="ud, kg, l…" /></label
						>
						<label
							>Categoría<select bind:value={categoryId}
								><option value="">Sin categoría</option
								>{#each categories.filter((c) => !c.archived || c._id === categoryId) as c (c._id)}<option
										value={c._id}>{c.name}</option
									>{/each}</select
							></label
						>
					{/if}
					<button type="submit">Guardar</button>{#if editing}<button
							type="button"
							onclick={resetEntity}>Cancelar</button
						>{/if}
				</fieldset>
			</form>
			<ul>
				{#each entities as entity (entity._id)}<li>
						<span
							>{entity.name}{entity.kind === 'product'
								? ` · ${entity.sku || 'Sin referencia'} · ${entity.unit}`
								: ''}{entity.archived ? ' (archivado)' : ''}</span
						><button disabled={busy} onclick={() => edit(entity)}>Editar</button><button
							disabled={busy}
							onclick={() => archive(entity)}>{entity.archived ? 'Restaurar' : 'Archivar'}</button
						>
					</li>{:else}<li>No hay registros todavía.</li>{/each}
			</ul>
		{/if}
	{/if}
	{@render children()}
</div>

<style>
	.inventory {
		max-width: 1200px;
		margin: auto;
	}
	nav,
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin: 1rem 0;
		align-items: end;
	}
	button,
	.nav-link,
	input,
	select,
	textarea {
		font: inherit;
		padding: 0.6rem;
		border: 1px solid #aaa;
		border-radius: 0.35rem;
	}
	button {
		cursor: pointer;
		background: #f3f4f6;
		color: #17212b;
	}
	.nav-link { display: inline-block; text-decoration: none; padding: 0.6rem; border: 1px solid #aaa; border-radius: 0.35rem; background: #f3f4f6; color: #17212b; }
	.nav-link:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible { outline: 3px solid #176b70; outline-offset: 2px; }
	button.active,
	.nav-link.active,
	button[type='submit'] {
		background: #183e43;
		color: white;
	}
	button:disabled {
		opacity: 0.6;
		cursor: wait;
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		margin-bottom: 0.7rem;
	}
	fieldset {
		border: 0;
		padding: 0;
		max-width: 36rem;
	}
	form {
		margin: 1rem 0;
	}
	.table {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
	}
	th,
	td {
		padding: 0.7rem;
		border-bottom: 1px solid #ddd;
		text-align: left;
	}
	.error,
	.negative {
		color: #a21919;
	}
	ul {
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		border-bottom: 1px solid #ddd;
		padding: 0.75rem 0;
	}
	li span {
		flex: 1;
		min-width: 10rem;
	}
</style>
