<script>
	import { page } from '$app/state';
	import { setContext, onMount } from 'svelte';
	import { getActiveDb } from '$lib/db';
	import { readInventory, stockAt, createMovement, saveEntity, movementCsv } from '$lib/inventory';

	let { children } = $props();
	let db = $state(null);
	let records = $state([]);
	let error = $state('');
	let notice = $state('');
	let busy = $state(false);
	let loading = $state(true);
	let kind = $derived(
		page.url.pathname.endsWith('/locations')
			? 'location'
			: page.url.pathname.endsWith('/categories')
				? 'category'
				: 'product'
	);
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
	let entityTitle = $derived(
		{ product: 'Productos', location: 'Ubicaciones', category: 'Categorías' }[kind]
	);
	const titleOf = (id) => records.find((r) => r._id === id)?.name || 'Sin categoría';
	const inventory = {
		get db() {
			return db;
		},
		get records() {
			return records;
		},
		get error() {
			return error;
		},
		get notice() {
			return notice;
		},
		get busy() {
			return busy;
		},
		get loading() {
			return loading;
		},
		get kind() {
			return kind;
		},
		get editing() {
			return editing;
		},
		get name() {
			return name;
		},
		set name(value) {
			name = value;
		},
		get sku() {
			return sku;
		},
		set sku(value) {
			sku = value;
		},
		get unit() {
			return unit;
		},
		set unit(value) {
			unit = value;
		},
		get categoryId() {
			return categoryId;
		},
		set categoryId(value) {
			categoryId = value;
		},
		get productId() {
			return productId;
		},
		set productId(value) {
			productId = value;
		},
		get type() {
			return type;
		},
		set type(value) {
			type = value;
		},
		get fromId() {
			return fromId;
		},
		set fromId(value) {
			fromId = value;
		},
		get toId() {
			return toId;
		},
		set toId(value) {
			toId = value;
		},
		get quantity() {
			return quantity;
		},
		set quantity(value) {
			quantity = value;
		},
		get note() {
			return note;
		},
		set note(value) {
			note = value;
		},
		get search() {
			return search;
		},
		set search(value) {
			search = value;
		},
		get locationFilter() {
			return locationFilter;
		},
		set locationFilter(value) {
			locationFilter = value;
		},
		get categoryFilter() {
			return categoryFilter;
		},
		set categoryFilter(value) {
			categoryFilter = value;
		},
		get since() {
			return since;
		},
		set since(value) {
			since = value;
		},
		get until() {
			return until;
		},
		set until(value) {
			until = value;
		},
		get products() {
			return products;
		},
		get locations() {
			return locations;
		},
		get categories() {
			return categories;
		},
		get movements() {
			return movements;
		},
		get visibleProducts() {
			return visibleProducts;
		},
		get history() {
			return history;
		},
		get entities() {
			return entities;
		},
		get entityTitle() {
			return entityTitle;
		},
		labels,
		titleOf,
		stockAt,
		resetEntity,
		submitEntity,
		submitMovement,
		edit,
		archive,
		exportCsv
	};
	setContext('inventory', inventory);

	function resetEntity() {
		editing = null;
		name = '';
		sku = '';
		unit = 'ud';
		categoryId = '';
	}

	$effect(() => {
		kind;
		resetEntity();
	});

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
		const instance = db;
		const version = generation;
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

<svelte:head><title>Inventario · SuperGalileo</title></svelte:head>

<div class="inventory">
	<header class="app-header">
		<div class="breadcrumbs">
			<a href="/">Aplicaciones</a><span>/</span><strong>Inventario</strong>
		</div>
		<a class="home-link" href="/" aria-label="Volver a inicio">SG</a>
	</header>
	<div class="module-heading">
		<div class="module-mark" aria-hidden="true">INV</div>
		<div>
			<p class="module-kicker">GESTIÓN DE ALMACÉN</p>
			<h1>Inventario</h1>
			<p class="module-description">
				Controla tus productos, existencias y operaciones desde un solo lugar.
			</p>
		</div>
	</div>
	{#if error}<p role="alert" class="error">{error}</p>{/if}
	{#if notice}<p role="status" aria-live="polite" aria-atomic="true" class="notice">
			{notice}
		</p>{/if}
	{#if loading}
		<p class="loading" role="status" aria-live="polite">Cargando inventario…</p>
	{:else if !db}
		<div class="connection-card">
			<strong>Base de datos no conectada</strong>
			<p>Conecta una base de datos para consultar y gestionar el almacén.</p>
			<a href="/settings/database">Configurar base de datos</a>
		</div>
	{:else}
		{@render children()}
	{/if}
</div>

<style>
	.inventory {
		--ink: #25232a;
		--muted: #716d78;
		--line: #e5e3e8;
		--accent: #714b67;
		--accent-dark: #593a50;
		--surface: #fff;
		--canvas: #f7f7f8;
		width: min(100%, 1480px);
		min-height: 100vh;
		margin: 0 auto;
		padding: 0 clamp(1rem, 3vw, 2.75rem) 3rem;
		background: var(--canvas);
		color: var(--ink);
		font-family: Inter, Arial, sans-serif;
		font-size: 15px;
		line-height: 1.45;
	}
	.app-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 54px;
		border-bottom: 1px solid var(--line);
	}
	.breadcrumbs {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		color: var(--muted);
		font-size: 0.83rem;
	}
	.breadcrumbs a,
	.home-link {
		color: inherit;
		text-decoration: none;
	}
	.breadcrumbs a:hover {
		color: var(--accent);
	}
	.breadcrumbs strong {
		color: var(--ink);
		font-weight: 650;
	}
	.home-link {
		display: grid;
		width: 31px;
		height: 31px;
		place-items: center;
		border-radius: 50%;
		background: var(--accent);
		color: white;
		font-size: 0.7rem;
		font-weight: 750;
		letter-spacing: 0.02em;
	}
	.module-heading {
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 1.8rem 0 1.15rem;
	}
	.module-mark {
		display: grid;
		width: 52px;
		height: 52px;
		flex: 0 0 52px;
		place-items: center;
		border-radius: 12px;
		background: #f0e9ef;
		color: var(--accent);
		font-size: 1.7rem;
	}
	.module-heading h1 {
		margin: 0;
		color: var(--ink);
		font-size: 1.6rem;
		font-weight: 650;
		letter-spacing: -0.035em;
		line-height: 1.15;
		text-align: left;
	}
	.module-kicker {
		margin: 0 0 0.2rem;
		color: var(--accent);
		font-size: 0.65rem;
		font-weight: 750;
		letter-spacing: 0.11em;
	}
	.module-description {
		margin: 0.25rem 0 0;
		color: var(--muted);
		font-size: 0.88rem;
	}
	:global(.inventory :is(a, button, input, select, textarea):focus-visible) {
		outline: 3px solid #d5a545;
		outline-offset: 2px;
	}
	.error,
	.notice,
	.loading,
	.connection-card {
		margin: 0.75rem 0;
		padding: 0.85rem 1rem;
		border: 1px solid var(--line);
		border-radius: 6px;
		background: var(--surface);
		line-height: 1.45;
	}
	.error {
		border-color: #efc9c6;
		background: #fff5f4;
		color: #962e2a;
	}
	.notice {
		border-color: #cce4d3;
		background: #f2faf4;
		color: #27623c;
	}
	.loading {
		color: var(--muted);
	}
	.connection-card {
		display: grid;
		justify-items: start;
		gap: 0.4rem;
		padding: 1.2rem;
	}
	.connection-card p {
		margin: 0;
		color: var(--muted);
	}
	.connection-card a {
		color: var(--accent);
		font-weight: 650;
	}
	@media (max-width: 600px) {
		.inventory {
			padding-right: 1rem;
			padding-left: 1rem;
		}
		.module-heading {
			align-items: flex-start;
		}
		.module-description {
			max-width: 34ch;
		}
	}
</style>
