<script>
	import { getActiveDb } from '$lib/db';
	import { autoCheckoutCoffee, loadCoffeeCheckout, pendingCoffeeOrders } from '$lib/wallet-coffee';
	import { dataOf } from '$lib/wallets';
	import Button from '$lib/comp/buttons/Button.svelte';
	import { mdiCashMultiple } from '@mdi/js';
	import { toast } from 'svelte5-toaster';
	import GridButton from '../buttons/GridButton.svelte';

	let processing = $state(false);
	let result = $state(null);
	let errorMessage = $state('');

	async function chargeAll() {
		if (processing) return;
		processing = true;
		result = null;
		errorMessage = '';
		try {
			const db = getActiveDb();
			if (!db) throw new Error('No hay ninguna base de datos activa.');
			const pending = await pendingCoffeeOrders(db);
			if (!pending.length) {
				result = { total: 0, charged: 0, failed: [] };
				return;
			}
			const previews = await Promise.allSettled(pending.map((order) => loadCoffeeCheckout(db, order._id)));
			const amountsAvailable = previews.every((preview) => preview.status === 'fulfilled');
			const total = amountsAvailable ? previews.reduce((sum, preview) => sum + Math.round(preview.value.Monto * 100), 0) : null;
			const amountText = total === null ? 'No se ha podido calcular el importe total.' : `Importe total aproximado: ${(total / 100).toFixed(2)} €.`;
			if (!confirm(`¿Cobrar ${pending.length} comandas pendientes con tarjeta monedero?\n${amountText}\nLas comandas o sus precios pueden cambiar antes del cobro.`)) return;
			result = await autoCheckoutCoffee(db, { method: 'Tarjeta', orderIds: pending.map((order) => order._id) });
			if (result.failed.length) {
				toast.warning(
					`Cobradas ${result.charged} de ${result.total}. ${result.failed.length} no se pudieron cobrar.`
				);
			} else {
				toast.success(
					result.total
						? `Se han cobrado ${result.charged} comandas.`
						: 'No hay comandas pendientes de cobro.'
				);
			}
		} catch (error) {
			errorMessage = `No se pudo completar el cobro automático: ${error.message}. Comprueba los movimientos antes de volver a intentarlo.`;
		} finally {
			processing = false;
		}
	}
</script>

<GridButton
	onclick={chargeAll}
	icon={mdiCashMultiple}
	label={processing ? 'Cobrando…' : 'Cobrar todas (auto)'}
	background="darkolivegreen"
	disabled={processing}
	spin={processing}
/>
{#if errorMessage}
	<p role="alert" class="checkout-result">{errorMessage}</p>
{/if}
{#if result}
	<div class="checkout-result" role="status" aria-live="polite">
		<p>{result.total ? `Cobradas ${result.charged} de ${result.total} comandas.` : 'No hay comandas pendientes de cobro.'}</p>
		{#if result.failed.length}
			<p>No se pudieron cobrar estas comandas:</p>
			<ul>
				{#each result.failed as failure}
					<li>{dataOf(failure.order).Persona || failure.order._id}: {failure.error.message}</li>
				{/each}
			</ul>
		{/if}
	</div>
{/if}

<style>
	.checkout-result {
		grid-column: 1 / -1;
		background: white;
		color: black;
		border: 1px solid #555;
		border-radius: 5px;
		padding: 12px;
		text-align: left;
	}
	.checkout-result p:last-child { margin-bottom: 0; }
	.checkout-result ul { padding-left: 1.5em; }
</style>
