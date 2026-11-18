<script>
	import { getContext } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { mdiArchive, mdiCoffee, mdiContentSave, mdiPencil, mdiPrinter, mdiUndo } from '@mdi/js';
	import Button from '$lib/comp/buttons/Button.svelte';
	import PersonSelector from '$lib/comp/PersonSelector.svelte';
	import {
		cents,
		dataOf,
		euro,
		METHODS,
		personKey,
		saveTicket,
		STATES,
		TYPES,
		WALLET_PREFIX
	} from '$lib/wallets';

	const getDb = getContext('wallet-db');
	let id = $derived(`${WALLET_PREFIX}${page.params.id}`);
	let doc = $state(null);
	let ticket = $derived(doc && dataOf(doc));
	let names = $state({});
	let draft = $state(null);
	let source = $state(null);
	let destination = $state(null);
	let saving = $state(false);
	let error = $state('');
	let canModify = $derived(
		ticket?.WalletLedger && !ticket.Archivado && ticket.Estado !== 'Revertido'
	);

	$effect(() => {
		const db = getDb();
		const key = id;
		let active = true;
		doc = null;
		draft = null;
		names = {};
		error = '';
		db.get(key)
			.then((result) => {
				if (active) doc = result;
			})
			.catch((failure) => {
				if (active) error = failure.status === 404 ? 'No se encontró el ticket.' : failure.message;
			});
		return () => {
			active = false;
		};
	});

	$effect(() => {
		const keys = [personKey(ticket?.Persona), personKey(ticket?.PersonaDestino)].filter(Boolean);
		const db = getDb();
		let active = true;
		if (keys.length)
			db.allDocs({ keys, include_docs: true })
				.then(({ rows }) => {
					if (active)
						names = Object.fromEntries(
							rows.filter(({ doc }) => doc).map(({ id, doc }) => [id, dataOf(doc).Nombre])
						);
				})
				.catch((failure) => {
					if (active) error = failure.message;
				});
		return () => {
			active = false;
		};
	});

	function nameFor(person) {
		return names[personKey(person)] || person;
	}

	function edit() {
		draft = { ...ticket };
		source = { key: personKey(ticket.Persona), label: nameFor(ticket.Persona) };
		destination = ticket.PersonaDestino
			? { key: personKey(ticket.PersonaDestino), label: nameFor(ticket.PersonaDestino) }
			: null;
		error = '';
	}

	async function change(action, event) {
		event?.preventDefault();
		if (!canModify || saving) return;
		if (
			action === 'reverse' &&
			!confirm(
				'¿Revertir este ticket? Se deshará su efecto en el saldo. Si es un cobro de cafetería, la comanda volverá a las listas activas.'
			)
		)
			return;
		if (
			action === 'archive' &&
			!confirm('¿Archivar este ticket? Se ocultará del historial sin cambiar los saldos.')
		)
			return;
		const db = getDb();
		const key = id;
		saving = true;
		error = '';
		try {
			await saveTicket(db, {
				id: key,
				revision: doc._rev,
				action,
				draft: draft && {
					...draft,
					Persona: source?.key,
					PersonaDestino: destination?.key,
					Metodo: draft.Tipo === 'Ingreso' ? 'Efectivo' : draft.Metodo
				}
			});
			if (getDb() !== db || id !== key) return;
			if (action === 'archive') await goto('/wallets');
			else {
				doc = await db.get(key);
				draft = null;
			}
		} catch (failure) {
			error = failure.message;
		} finally {
			saving = false;
		}
	}
</script>

{#if error}<p role="alert">{error}</p>{/if}
{#if ticket}
	<h2>Ticket <code>{ticket.Ticket || page.params.id}</code></h2>
	{#if draft}
		<form class="no-print" onsubmit={(event) => change('save', event)}>
			<fieldset>
				<legend>Editar movimiento</legend>
				{#if ticket.Origen !== 'coffee_shop'}
					<label
						>Tipo <select bind:value={draft.Tipo}
							>{#each TYPES as type}<option value={type}>{type}</option>{/each}</select
						></label
					>
					<label
						>Método
						{#if draft.Tipo === 'Ingreso'}<select disabled><option>Efectivo</option></select>
						{:else}<select bind:value={draft.Metodo}
								>{#each METHODS as method}<option value={method}>{method}</option>{/each}</select
							>{/if}
					</label>
					<label
						>Importe (€) <input
							type="number"
							step="0.01"
							min="0.01"
							bind:value={draft.Monto}
							required
						/></label
					>
					<label
						>Estado <select bind:value={draft.Estado}
							>{#each STATES as state}<option value={state}>{state}</option>{/each}</select
						></label
					>
					<PersonSelector label="Monedero" required visibleOnly bind:selected={source} />
					{#if draft.Tipo === 'Transferencia'}<PersonSelector
							label="Monedero destino"
							required
							visibleOnly
							bind:selected={destination}
						/>{/if}
				{:else}
					<p>
						Para corregir el importe, la persona o el método, revierte el cobro y vuelve a cobrar la
						comanda.
					</p>
				{/if}
				<label>Notas <textarea bind:value={draft.Notas}></textarea></label>
			</fieldset>
			<div class="actions">
				<Button type="submit" icon={mdiContentSave} label="Guardar" disabled={saving} />
				<Button icon={mdiUndo} label="Cancelar" disabled={saving} onclick={() => (draft = null)} />
			</div>
		</form>
	{:else}
		<dl>
			<dt>Fecha</dt>
			<dd>{ticket.Fecha ? new Date(ticket.Fecha).toLocaleString('es-ES') : '—'}</dd>
			<dt>Operación</dt>
			<dd>{ticket.Tipo} · {ticket.Metodo}</dd>
			<dt>Importe</dt>
			<dd><strong>{euro(cents(ticket.Monto))}</strong></dd>
			<dt>Monedero</dt>
			<dd>{nameFor(ticket.Persona)}</dd>
			{#if ticket.PersonaDestino}<dt>Destino</dt>
				<dd>{nameFor(ticket.PersonaDestino)}</dd>{/if}
			<dt>Estado</dt>
			<dd>{ticket.Estado}{ticket.Archivado ? ' · Archivado' : ''}</dd>
			{#if ticket.Comanda}<dt>Comanda</dt>
				<dd>{ticket.Comanda}</dd>{/if}
			{#if ticket.Notas}<dt>Notas</dt>
				<dd>{ticket.Notas}</dd>{/if}
		</dl>
		{#if ticket.Reversiones?.length}
			<details>
				<summary>Cobros anteriores revertidos</summary>
				<ul>
					{#each ticket.Reversiones as record}<li>
							{new Date(record.Fecha).toLocaleString('es-ES')} · {record.Metodo} · {euro(
								cents(record.Monto)
							)}{record.Notas ? ` · ${record.Notas}` : ''}
						</li>{/each}
				</ul>
			</details>
		{/if}
		<div class="actions no-print">
			<Button icon={mdiPrinter} label="Imprimir" onclick={() => window.print()} />
			{#if ticket.Origen === 'coffee_shop'}<Button
					type="link"
					href="/coffee_shop"
					icon={mdiCoffee}
					label="Cafetería"
				/>{/if}
			{#if canModify}
				<Button icon={mdiPencil} label="Editar" disabled={saving} onclick={edit} />
				<Button
					icon={mdiUndo}
					label="Revertir"
					disabled={saving}
					onclick={() => change('reverse')}
				/>
				{#if ticket.Origen !== 'coffee_shop'}<Button
						icon={mdiArchive}
						label="Archivar"
						disabled={saving}
						onclick={() => change('archive')}
					/>{/if}
			{/if}
		</div>
		{#if !ticket.WalletLedger}<p>
				Ticket histórico: su saldo ya está incluido en la ficha de la persona. Solo se puede
				consultar.
			</p>{/if}
	{/if}
{:else if !error}<p>Cargando ticket…</p>{/if}

<style>
	form {
		max-width: 540px;
	}
	fieldset,
	label {
		display: grid;
		gap: 8px;
	}
	dl {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: 6px 16px;
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	code {
		overflow-wrap: anywhere;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-block: 12px;
	}
</style>
