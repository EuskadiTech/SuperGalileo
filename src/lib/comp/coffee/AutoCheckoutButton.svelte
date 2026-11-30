<script>
	import { getActiveDb } from '$lib/db';
	import { autoCheckoutCoffee } from '$lib/wallet-coffee';
	import Button from '$lib/comp/buttons/Button.svelte';
	import { mdiCashMultiple } from '@mdi/js';
	import { toast } from 'svelte5-toaster';
	import GridButton from '../buttons/GridButton.svelte';

	let processing = $state(false);

	async function chargeAll() {
		if (processing) return;
		const db = getActiveDb();
		if (!db) {
			toast.error('No hay ninguna base de datos activa.');
			return;
		}
		if (!confirm('¿Cobrar todas las comandas pendientes con tarjeta monedero?')) return;

		processing = true;
		try {
			const result = await autoCheckoutCoffee(db, { method: 'Tarjeta' });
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
			toast.error(`Error en el cobro automático: ${error.message}`);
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
