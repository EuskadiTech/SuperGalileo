<script>
	import Button from '$lib/comp/buttons/Button.svelte';
	import GridButton from '$lib/comp/buttons/GridButton.svelte';
	import AutoCheckoutButton from '$lib/comp/coffee/AutoCheckoutButton.svelte';
	import { mdiCoffeeMaker, mdiPlus } from '@mdi/js';
	import { onMount, tick } from 'svelte';
	let showConfirmation = $state(false);
	let dialog = $state();
	let closeTimer;

	onMount(() => {
		let mounted = true;
		window.dispatchEvent(new CustomEvent('sidebar-closed'));
		try {
			showConfirmation = sessionStorage.getItem('coffee_confirmation_overlay') === '1';
			sessionStorage.removeItem('coffee_confirmation_overlay');
			if (showConfirmation) tick().then(() => {
				if (!mounted || !dialog) return;
				dialog.showModal();
				closeTimer = setTimeout(() => dialog?.close(), 3000);
			});
		} catch {}
		return () => {
			mounted = false;
			clearTimeout(closeTimer);
		};
	});

	function closeConfirmation() {
		clearTimeout(closeTimer);
		showConfirmation = false;
	}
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
	<dialog class="confirmation" bind:this={dialog} onclose={closeConfirmation} aria-labelledby="confirmation-title">
		<h1 id="confirmation-title">¡Enviado a cocina!</h1>
		<p>Esta pantalla se cerrará en 3 segundos.</p>
		<div class="progress" aria-hidden="true"><div class="progress-bar"></div></div>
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
	.progress { width: min(300px, 80%); height: 12px; background: #ffffff66; border-radius: 6px; overflow: hidden; }
	.progress-bar { height: 100%; background: white; transform-origin: left; animation: countdown 3s linear forwards; }
	@keyframes countdown { from { transform: scaleX(1); } to { transform: scaleX(0); } }
	@media (prefers-reduced-motion: reduce) { .progress-bar { animation: none; } }
</style>
