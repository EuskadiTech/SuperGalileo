<script>
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { getActiveDb, getActiveDbConfig, safeRandomString } from '$lib/db';
	import SvgIcon from '@jamescoyle/svelte-icon';
	import { mdiArrowLeft, mdiContentSave, mdiDelete, mdiNote, mdiPrinter } from '@mdi/js';
	import Button from '$lib/comp/buttons/Button.svelte';
	import PersonSelector from '$lib/comp/PersonSelector.svelte';
	import { m } from '$lib/paraglide/messages';
	import { toast } from 'svelte5-toaster';

	let idParam = $derived(page.params.id);
	let savedId = $state(null);
	let isNew = $derived(idParam === '_new' && !savedId);

	let activeDbName = $state('');
	let dbInstance = $state(null);

	let asunto = $state('');
	let contenido = $state('');
	let autor = $state(null);
	let loadedDoc = $state(null);
	let saving = $state(false);
	let loadVersion = 0;

	function loadActiveDatabase() {
		const activeDb = getActiveDbConfig();
		dbInstance = getActiveDb();
		if (activeDb && dbInstance) {
			activeDbName = activeDb.localDatabase;
			loadData();
		} else {
			console.warn('No hay base de datos activa seleccionada.');
		}
	}

	async function loadData(id = idParam) {
		const version = ++loadVersion;
		loadedDoc = null;
		asunto = '';
		contenido = '';
		autor = null;
		if (!dbInstance) return;
		if (isNew) {
			asunto = '';
			contenido = '';
			autor = null;
			loadedDoc = null;
			return
		};

		try {
			const doc = await dbInstance.get(savedId || `notas:${id}`);
			if (version !== loadVersion) return;
			const data = doc.data || doc;
			asunto = data.Asunto || '';
			contenido = data.Contenido || '';
			autor = null;
			if (data.Autor) {
				const personId = data.Autor.startsWith('personas:') ? data.Autor : 'personas:' + data.Autor;
				autor = { key: personId, label: personId };
			}
			loadedDoc = doc;
		} catch (err) {
			if (version !== loadVersion) return;
			if (err.status === 404) {
				console.error('La nota solicitada no existe.');
			} else {
				console.error('Error al cargar datos: ' + err.message);
			}
		}
	}

	async function saveNote(e) {
		e.preventDefault();
		if (!dbInstance || saving || (!isNew && !loadedDoc)) return;

		const docId = isNew
			? `notas:${safeRandomString()}` // Use default size
			: `notas:${idParam}`;

		const payload = { ...(loadedDoc || { _id: docId }) };
		const fields = {
			Asunto: asunto.trim(),
			Contenido: contenido,
			Autor: (autor?.key || ':').split(':')[1] || null
		};
		if (!loadedDoc || loadedDoc.data) {
			payload.data = { ...(loadedDoc?.data || {}), ...fields };
		} else {
			Object.assign(payload, fields);
		}
		const version = loadVersion;
		saving = true;

		try {
			const result = await dbInstance.put(payload);
			if (version !== loadVersion) return;
			loadedDoc = { ...payload, _rev: result.rev };
			savedId = result.id;
			toast.success('¡Guardado!')
			await goto(`/notes/${encodeURIComponent(result.id.slice('notas:'.length))}`, { replaceState: true });
		} catch (err) {
			toast.error('Error al guardar', {description: err.message})
		} finally {
			saving = false;
		}
	}

	async function deleteNote() {
		if (!dbInstance || isNew || !loadedDoc || saving) return;
		if (!confirm(`¿Seguro que deseas eliminar la nota "${asunto}"?`)) return;

		try {
			await dbInstance.remove(loadedDoc);
			toast.success('¡Borrado!')
			goto('/notes');
		} catch (err) {
			toast.error('Error al eliminar', {description: err.message})
		}
	}

	onMount(() => {
		try {
			const config = getActiveDbConfig();

			if (!config) {
				return;
			}

			dbInstance = getActiveDb();
		} catch (error) {
			console.error(
				m.db_load_error({ error: error.message })
			);
		}
	});

	$effect(() => {
		if (dbInstance && idParam) {
			const id = idParam;
			untrack(() => {
				savedId = null;
				loadedDoc = null;
				loadData(id);
			});
			window.dispatchEvent(new CustomEvent('sidebar-closed'));
		}
	});
</script>

{#if dbInstance}
	<form onsubmit={saveNote}>
		<textarea rows="1" class="title" bind:value={asunto} placeholder="Título de la nota" required></textarea>
		<textarea class="body" bind:value={contenido} placeholder="Escribe el contenido..."></textarea>

		<div class="actions">
			<Button type="submit" label={'Guardar'} icon={mdiContentSave} />
			<Button
				type="action"
				onclick={() => {window.print()}}
				icon={mdiPrinter}
				label="Imprimir"
			/>
			{#if !isNew && loadedDoc }
				<Button
					type="action"
					onclick={deleteNote}
					icon={mdiDelete}
					label="Eliminar"
					background="#b91c1c"
				/>
			{/if}
		</div>
	</form>
{/if}

<style>
	form {
		height: 100%;
		display: flex;
		flex-direction: column;
		gap: 2.5px;
	}
	textarea.title {
		background-color: white !important;
		border: none;
		border-left: 5px solid var(--accent);
		font-size: 22.5px;
		padding: 8px;
		margin: 0;
		field-sizing: content;
	}
	textarea.body {
		background-color: white;
		border: none;
		border-left: 5px solid var(--accent);
		flex: 1;
		margin: 0;
		font-size: 17.5px;
		line-height: 1.75;
	}
	.actions {
		display: flex;
		gap: 5px;
		flex-direction: row;
		width: 100%;
		justify-content: space-between;
	}
	@media print {
		.actions {
			display: none;
		}
	}
</style>
