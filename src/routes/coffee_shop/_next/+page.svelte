<script>
	import Button from '$lib/comp/buttons/Button.svelte';
	import GridButton from '$lib/comp/buttons/GridButton.svelte';
	import AutoCheckoutButton from '$lib/comp/coffee/AutoCheckoutButton.svelte';
	import { mdiCoffeeMaker, mdiPlus } from '@mdi/js';
	import { onMount, tick } from 'svelte';
	let showConfirmation = $state(false);
	let dialog = $state();

	onMount(() => {
		window.dispatchEvent(new CustomEvent('sidebar-closed'));
		try {
			showConfirmation = sessionStorage.getItem('coffee_confirmation_overlay') === '1';
			sessionStorage.removeItem('coffee_confirmation_overlay');
			if (showConfirmation) tick().then(() => dialog?.showModal());
		} catch {}
	});
</script>

<div class="co">
	<h1 style="margin-top: 50px;">¡Comanda guardada!</h1>
	<div class="hero3 grid">
		<GridButton type="link" href="/coffee_shop/_new" icon={mdiPlus} label="Nueva comanda" background="green" />
		<GridButton type="link" href="/coffee_shop/_kitchen" icon={mdiCoffeeMaker} label="Preparar café" background="purple" />
		<AutoCheckoutButton />
	</div>
</div>
{#if showConfirmation}
	<dialog class="confirmation" bind:this={dialog} onclose={() => showConfirmation = false} aria-labelledby="confirmation-title">
		<h1 id="confirmation-title">¡Enviado a cocina!</h1>
		<button type="button" onclick={() => dialog.close()}>Continuar</button>
	</dialog>
{/if}

<style>
	div.co {
		padding: 15px;
		background-color: wheat;
		height: 100%;
		display: flex;
		flex-direction: column;
		gap: 5px;
	}
	.confirmation[open] { position: fixed; inset: 0; width: 100%; max-width: none; height: 100%; max-height: none; margin: 0; border: 0; background: #176d32; color: white; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 30px; padding: 20px; text-align: center; }
	.confirmation h1 { line-height: 1.2; }
	.confirmation button { background: white; color: #174b28; font-size: 1.25rem; }
</style>
