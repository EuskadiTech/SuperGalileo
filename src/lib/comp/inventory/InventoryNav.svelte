<script>
	let { current } = $props();
	const links = [
		['stock', 'Resumen', '/inventory'],
		['movement', 'Operaciones', '/inventory/movement'],
		['history', 'Historial', '/inventory/history'],
		['catalog', 'Productos', '/inventory/catalog/products']
	];
</script>

<nav class="section-nav" aria-label="Secciones del inventario">
	<div class="nav-links">
		{#each links as [key, label, href] (key)}
			<a class:active={current === key} aria-current={current === key ? 'page' : undefined} {href}
				>{label}</a
			>
		{/each}
	</div>
	<a class="new-operation" href="/inventory/movement"
		><span aria-hidden="true">+</span> Nuevo movimiento</a
	>
</nav>

<style>
	.section-nav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin: 0 0 1.45rem;
		border-bottom: 1px solid var(--line);
	}
	.nav-links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.15rem;
	}
	.section-nav a {
		display: inline-flex;
		min-height: 43px;
		align-items: center;
		justify-content: center;
		padding: 0.55rem 0.85rem;
		border: 0;
		border-bottom: 2px solid transparent;
		background: transparent;
		color: #686570;
		font-size: 0.87rem;
		font-weight: 550;
		text-decoration: none;
		white-space: nowrap;
	}
	.section-nav a:hover,
	.section-nav a.active {
		border-bottom-color: var(--accent);
		color: var(--accent-dark);
	}
	.section-nav a.new-operation {
		min-height: 34px;
		margin-bottom: 5px;
		padding: 0.4rem 0.7rem;
		border: 1px solid var(--accent);
		border-radius: 4px;
		background: var(--accent);
		color: #fff;
		font-size: 0.8rem;
		font-weight: 650;
	}
	.new-operation span {
		margin-right: 0.35rem;
		font-size: 1.1rem;
		line-height: 0.8;
	}
	.section-nav a.new-operation:hover {
		background: var(--accent-dark);
	}
	@media (max-width: 650px) {
		.section-nav {
			align-items: flex-start;
			flex-direction: column-reverse;
			gap: 0.25rem;
			padding-bottom: 0.5rem;
		}
		.section-nav a.new-operation {
			align-self: flex-end;
		}
		.nav-links {
			width: 100%;
		}
		.nav-links a {
			flex: 1;
			padding-right: 0.45rem;
			padding-left: 0.45rem;
		}
	}
</style>
