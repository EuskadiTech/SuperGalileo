<script>
	import { goto } from '$app/navigation';

	let { current } = $props();
</script>

<select class="section-nav" aria-label="Secciones del inventario" onchange={(e) => goto(e.currentTarget.value)} bind:value={current}>
	<option value="/inventory">Resumen</option>
	<option value="/inventory/movement">Operaciones</option>
	<option value="/inventory/history">Historial</option>
	<option value="/inventory/catalog/products">Productos</option>
</select>

<style>
	.section-nav {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		background: white;
		border: 1px solid #d5d2d9;
		margin-bottom: 0.5rem;
		color: black;
	}
</style>
