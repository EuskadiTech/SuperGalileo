<script>
	import { BrowserQRCodeReader } from '@zxing/browser';
	import { onMount } from 'svelte';
	import { mdiClose } from '@mdi/js';
	import Button from '$lib/comp/buttons/Button.svelte';

	let { onscan, onclose } = $props();
	let video = $state();
	let error = $state('');

	onMount(() => {
		let controls;
		let stopped = false;
		const reader = new BrowserQRCodeReader();
		reader
			.decodeFromConstraints(
				{ video: { facingMode: { ideal: 'environment' } } },
				video,
				(result, _, scanner) => {
					if (!result || stopped) return;
					stopped = true;
					scanner.stop();
					onscan(result.getText());
				}
			)
			.then((scanner) => {
				if (stopped) scanner.stop();
				else controls = scanner;
			})
			.catch(() => {
				if (!stopped)
					error =
						'No se pudo abrir la cámara. Comprueba los permisos o selecciona el monedero manualmente.';
			});
		return () => {
			stopped = true;
			controls?.stop();
		};
	});
</script>

{#if error}<p role="alert">{error}</p>{/if}
<!-- svelte-ignore a11y_media_has_caption -->
<video bind:this={video} muted playsinline aria-label="Cámara para escanear el monedero"></video>
<Button icon={mdiClose} label="Cerrar cámara" onclick={onclose} />

<style>
	video {
		display: block;
		max-width: min(100%, 400px);
		margin-block: 8px;
	}
</style>
