<script>
	import { onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { BrowserQRCodeReader } from '@zxing/browser';
	import { getActiveDb, getActiveDbConfig, safeRandomString, syncOnce } from '$lib/db';
	import { parseConfigurationQr } from '$lib/configuration-qr';
	import { DEFAULT_PREFERENCES, activePersonKey, readPreferences, setActivePersonKey, writePreferences } from '$lib/preferences';
	import PersonSelector from '$lib/comp/PersonSelector.svelte';

	let step = $state(0);
	let db = $state(null);
	let selected = $state(null);
	let creating = $state(false);
	let name = $state('');
	let region = $state('');
	let preferences = $state({ ...DEFAULT_PREFERENCES });
	let error = $state('');
	let busy = $state(false);
	let loadingPreferences = $state(false);
	let preferencesFailed = $state(false);
	let createdKey = null;
	let video = $state();
	let controls;
	let scanning = $state(false);
	let generation = 0;
	let qrText = $state('');
	let hasConfiguration = $state(false);

	onMount(() => {
		hasConfiguration = Boolean(getActiveDbConfig());
		return () => stopCamera();
	});

	function stopCamera() {
		scanning = false;
		generation++;
		controls?.stop();
		controls = undefined;
	}

	async function startCamera() {
		error = '';
		scanning = true;
		const current = ++generation;
		await tick();
		try {
			const scanner = await new BrowserQRCodeReader().decodeFromVideoDevice(undefined, video, (result) => {
				if (result && scanning && current === generation) {
					stopCamera();
					configure(result.getText());
				}
			});
			if (scanning && current === generation) controls = scanner;
			else scanner.stop();
		} catch {
			if (current === generation) {
				scanning = false;
				error = 'No se pudo abrir la cámara. Comprueba los permisos o pega la configuración.';
			}
		}
	}

	async function configure(text) {
		stopCamera();
		error = '';
		busy = true;
		let registered = false;
		try {
			const config = parseConfigurationQr(text);
			const stored = JSON.parse(localStorage.getItem('pouchdb_connections_v1') || '[]');
			if (!Array.isArray(stored)) throw new Error('No se puede leer la configuración guardada.');
			if (stored.some((item) => item.localDatabase === config.localDatabase)) throw new Error('Ya existe una configuración para esa base local. Utiliza la configuración existente.');
			localStorage.setItem('pouchdb_connections_v1', JSON.stringify([...stored, config]));
			localStorage.setItem('active_database_id', config.id);
			registered = true;
			hasConfiguration = true;
			window.dispatchEvent(new CustomEvent('database-updated'));
			await prepareDatabase(config);
		} catch (failure) {
			error = registered ? `${failure.message}. Puedes volver a intentarlo con «Usar base de datos actual».` : failure.message;
		} finally { busy = false; }
	}

	async function prepareDatabase(config = getActiveDbConfig()) {
		if (!config) throw new Error('No hay una base de datos configurada.');
		if (config.syncEnabled) await syncOnce(config);
		db = getActiveDb();
		const key = activePersonKey();
		if (key) selected = { key };
		step = 2;
	}

	async function useExisting() {
		error = '';
		busy = true;
		try { await prepareDatabase(); }
		catch (failure) { error = `No se pudo sincronizar la base de datos: ${failure.message}. Puedes volver a intentarlo.`; }
		finally { busy = false; }
	}

	$effect(() => {
		const key = !creating && selected?.key;
		const database = db;
		let active = true;
		preferences = { ...DEFAULT_PREFERENCES };
		preferencesFailed = false;
		if (key && database) {
			loadingPreferences = true;
			readPreferences(database, key).then((value) => { if (active) preferences = value; })
				.catch((failure) => { if (active) { preferencesFailed = true; error = `No se pudieron cargar las preferencias: ${failure.message}. Vuelve a seleccionar la persona.`; } })
				.finally(() => { if (active) loadingPreferences = false; });
		} else loadingPreferences = false;
		return () => { active = false; };
	});

	async function save() {
		error = '';
		if (creating && !name.trim()) { error = 'Escribe tu nombre.'; return; }
		if (!creating && !selected?.key) { error = 'Elige una persona o crea una nueva.'; return; }
		busy = true;
		try {
			let key = selected?.key;
			if (creating) {
				key = createdKey;
				if (!key) {
					key = `personas:${Date.now()}_${safeRandomString()}`;
					await db.put({ _id: key, data: { Nombre: name.trim(), Region: region.trim(), Roles: '', Oculto: false, markdown: '', Monedero_Balance: 0 } });
					createdKey = key;
				}
			}
			await writePreferences(db, key, preferences);
			setActivePersonKey(key);
			step = 3;
		} catch (failure) { error = `No se pudieron guardar las preferencias: ${failure.message}`; }
		finally { busy = false; }
	}
</script>

<svelte:head><title>Bienvenida | SuperGalileo</title></svelte:head>
<main class="onboarding">
	{#if step === 0}
		<h1>¡Te damos la bienvenida a SuperGalileo!</h1>
		<p>Con este programa te ayudaremos a realizar algunas actividades escolares.</p>
		<button type="button" onclick={() => { step = 1; error = ''; }}>Siguiente →</button>
	{:else if step === 1}
		<h1>Primero... ¡Escanea el código QR de configuración!</h1>
		{#if hasConfiguration}<p>Ya hay una base de datos configurada, ¿Quieres utilizarla?</p><button type="button" onclick={useExisting} disabled={busy}>Utilizar Base de datos actual</button>{/if}
		<hr style="margin: 1em 0;" />
		<p>Usa el código QR de configuración de tu centro.</p>
		{#if scanning}
			<video bind:this={video} muted playsinline aria-label="Cámara para escanear el código de configuración"></video>
			<button type="button" onclick={stopCamera}>Cerrar cámara</button>
		{:else}
			<button type="button" onclick={startCamera} disabled={busy}>Abrir cámara</button>
		{/if}
		<hr style="margin: 1em 0;" />
		<details><summary><strong>Introducir la configuración manualmente</strong></summary><label>Contenido del código QR<textarea bind:value={qrText} rows="4"></textarea></label><button type="button" onclick={() => configure(qrText)} disabled={busy}>Usar configuración</button></details>
		{#if busy}<p role="status">Preparando la base de datos y sincronizando si es necesario…</p>{/if}
	{:else if step === 2}
		<h1>¡Muy bien! Ahora nos gustaría saber tus preferencias</h1>
		<h2>¿Quién eres?</h2>
		<label><input type="radio" bind:group={creating} value={false} /> Elegir una persona</label>
		<label><input type="radio" bind:group={creating} value={true} /> Crear una persona nueva</label>
		{#if creating}
			<label>Nombre <input type="text" bind:value={name} /></label>
			<label>Aula o región (opcional) <input type="text" bind:value={region} /></label>
		{:else}
			<PersonSelector bind:selected />
		{/if}
		<h2>{!creating && selected ? 'Confirma tus preferencias' : '¿Cuáles son tus preferencias?'}</h2>
		{#if loadingPreferences}<p role="status">Cargando preferencias…</p>{/if}
		<fieldset disabled={loadingPreferences || busy}>
			<legend>Al elegir una opción de un grupo</legend>
			<label><input type="radio" bind:group={preferences.closeGroup} value={false} /> Dejar abierto el grupo</label>
			<label><input type="radio" bind:group={preferences.closeGroup} value={true} /> Cerrar solo ese grupo</label>
		</fieldset>
		<fieldset disabled={loadingPreferences || busy}>
			<legend>Al guardar una comanda</legend>
			<p>Puedes elegir varias opciones. Si no eliges ninguna, no se añade ningún aviso.</p>
			<p>La vibración y el sonido dependen del dispositivo y del navegador.</p>
			<label><input type="checkbox" bind:checked={preferences.vibrate} /> Vibrar</label>
			<label><input type="checkbox" bind:checked={preferences.sound} /> Reproducir un sonido de confirmación</label>
			<label><input type="checkbox" bind:checked={preferences.overlay} /> Mostrar «¡Enviado a cocina!» sobre un fondo verde</label>
		</fieldset>
		<button type="button" onclick={save} disabled={busy || loadingPreferences || preferencesFailed}>{busy ? 'Guardando…' : 'Guardar preferencias →'}</button>
	{:else}
		<h1>¡Listo! Vamos a empezar</h1>
		<button type="button" onclick={() => goto('/')}>Continuar →</button>
	{/if}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
</main>

<style>
	.onboarding { max-width: 680px; margin: 0 auto; padding: 20px; }
	h1, h2 { text-align: left; line-height: 1.2; margin: 0 0 20px; }
	p { line-height: 1.4; }
	fieldset, details { margin: 15px 0; }
	fieldset label { display: flex; align-items: center; gap: 8px; margin: 12px 0; }
	input[type='radio'] { width: 24px; height: 24px; margin-right: 8px; }
	video { display: block; width: min(100%, 500px); margin: 15px 0; }
	.error { background: #ffe1e1; color: #6f1111; padding: 12px; margin-top: 15px; }
</style>
