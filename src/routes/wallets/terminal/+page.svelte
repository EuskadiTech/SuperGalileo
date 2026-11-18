<script>
	import { getContext } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { mdiArrowLeft, mdiArrowRight, mdiCheck, mdiQrcodeScan } from '@mdi/js';
	import Button from '$lib/comp/buttons/Button.svelte';
	import PersonSelector from '$lib/comp/PersonSelector.svelte';
	import WalletQrScanner from '$lib/comp/wallets/WalletQrScanner.svelte';
	import { loadCoffeeCheckout } from '$lib/wallet-coffee';
	import {
		cents,
		dataOf,
		euro,
		METHODS,
		orderTicketKey,
		saveTicket,
		TYPES,
		visiblePerson,
		WALLET_PREFIX,
		walletQrKey
	} from '$lib/wallets';

	const getDb = getContext('wallet-db');
	let coffeeId = $derived(page.url.searchParams.get('coffee'));
	let checkout = $state(null);
	let loading = $state(false);
	let unavailable = $state(false);
	let step = $state(1);
	let kind = $state('Ingreso');
	let method = $state('Efectivo');
	let amount = $state();
	let notes = $state('');
	let source = $state(null);
	let destination = $state(null);
	let scanning = $state(false);
	let saving = $state(false);
	let error = $state('');
	let effectiveMethod = $derived(kind === 'Ingreso' ? 'Efectivo' : method);

	$effect(() => {
		const id = coffeeId;
		const db = getDb();
		let current = true;
		checkout = null;
		unavailable = false;
		loading = Boolean(id);
		kind = id ? 'Gasto' : 'Ingreso';
		method = id ? 'Tarjeta' : 'Efectivo';
		amount = undefined;
		notes = '';
		source = null;
		destination = null;
		scanning = false;
		error = '';
		step = 1;
		if (id) {
			loadCoffeeCheckout(db, id)
				.then(async (order) => {
					const person = dataOf(await db.get(order.Persona));
					if (!current) return;
					checkout = order;
					amount = order.Monto;
					source = { key: order.Persona, label: person.Nombre || order.Persona };
				})
				.catch((failure) => {
					if (!current) return;
					unavailable = true;
					error = `No se pudo abrir el cobro: ${failure.message}`;
				})
				.finally(() => {
					if (current) loading = false;
				});
		}
		return () => {
			current = false;
		};
	});

	async function scan(text) {
		scanning = false;
		const db = getDb();
		const key = walletQrKey(text);
		try {
			if (!key) throw new Error();
			const person = dataOf(await db.get(key));
			if (!visiblePerson(person)) throw new Error();
			if (getDb() === db) {
				source = { key, label: person.Nombre || key };
				error = '';
			}
		} catch {
			if (getDb() === db) error = 'El QR no corresponde a un monedero visible.';
		}
	}

	async function next(event) {
		event.preventDefault();
		if (saving || loading || unavailable) return;
		error = '';
		try {
			if (cents(amount) <= 0) throw new Error('Introduce un importe mayor que cero.');
			if (step === 1 && !coffeeId) {
				step = 2;
				return;
			}
			if (
				!source ||
				(kind === 'Transferencia' && (!destination || source.key === destination.key))
			) {
				throw new Error('Selecciona el monedero y, para una transferencia, un destino distinto.');
			}
			if (step !== 3) {
				scanning = false;
				step = 3;
				return;
			}

			saving = true;
			const db = getDb();
			const orderId = coffeeId;
			const id = orderId ? orderTicketKey(orderId) : `${WALLET_PREFIX}${crypto.randomUUID()}`;
			await saveTicket(db, {
				id,
				draft: {
					Tipo: kind,
					Metodo: effectiveMethod,
					Monto: amount,
					Persona: source.key,
					PersonaDestino: destination?.key,
					Notas: notes
				},
				coffee: orderId && {
					id: orderId,
					load: async () => {
						const latest = await loadCoffeeCheckout(db, orderId);
						if (latest.revision !== checkout.revision || latest.Monto !== checkout.Monto) {
							throw new Error(
								'La comanda o su precio han cambiado. Recarga la página antes de cobrar.'
							);
						}
						return latest;
					}
				}
			});
			if (getDb() === db && coffeeId === orderId && page.url.pathname === '/wallets/terminal') {
				await goto(`/wallets/${encodeURIComponent(id.slice(WALLET_PREFIX.length))}`);
			}
		} catch (failure) {
			error = failure.message;
		} finally {
			saving = false;
		}
	}
</script>

<h2>Datáfono</h2>
{#if error}<p role="alert">{error}</p>{/if}
{#if loading}
	<p>Cargando comanda…</p>
{:else if !unavailable}
	<form onsubmit={next}>
		{#if step === 1}
			<fieldset>
				<legend>1. Operación</legend>
				{#if checkout}<p><strong>{checkout.Comanda}</strong> · {source.label}</p>{/if}
				<label
					>Tipo
					<select bind:value={kind} disabled={Boolean(coffeeId)}>
						{#each TYPES as type}<option value={type}>{type}</option>{/each}
					</select>
				</label>
				<label
					>Método
					{#if kind === 'Ingreso'}
						<select disabled><option>Efectivo</option></select>
					{:else}
						<select bind:value={method}>
							{#each coffeeId ? ['Tarjeta', 'Efectivo'] : METHODS as value}
								<option {value}>{value === 'Tarjeta' ? 'Tarjeta monedero' : value}</option>
							{/each}
						</select>
					{/if}
				</label>
				<label
					>Importe (€) <input
						type="number"
						step="0.01"
						min="0.01"
						bind:value={amount}
						readonly={Boolean(coffeeId)}
						required
					/></label
				>
				<label>Notas <textarea bind:value={notes}></textarea></label>
			</fieldset>
		{:else if step === 2}
			<fieldset>
				<legend>2. Monederos</legend>
				<PersonSelector label="Monedero" required visibleOnly bind:selected={source} />
				{#if scanning}
					<WalletQrScanner onscan={scan} onclose={() => (scanning = false)} />
				{:else}
					<Button icon={mdiQrcodeScan} label="Escanear QR" onclick={() => (scanning = true)} />
				{/if}
				{#if kind === 'Transferencia'}
					<PersonSelector
						label="Monedero destino"
						required
						visibleOnly
						bind:selected={destination}
					/>
				{/if}
			</fieldset>
		{:else}
			<fieldset>
				<legend>{coffeeId ? '2' : '3'}. Confirmación</legend>
				<p><strong>{kind} · {euro(cents(amount))}</strong> · {effectiveMethod}</p>
				<p>
					{source.label}{#if kind === 'Transferencia'}
						→ {destination.label}{/if}
				</p>
				{#if checkout}<p>Comanda: {checkout.Comanda}</p>{/if}
				{#if notes}<p>{notes}</p>{/if}
			</fieldset>
		{/if}
		<div class="actions">
			{#if step > 1}<Button
					icon={mdiArrowLeft}
					label="Atrás"
					disabled={saving}
					onclick={() => {
						step = coffeeId ? 1 : step - 1;
						scanning = false;
						error = '';
					}}
				/>{/if}
			<Button
				type="submit"
				icon={step === 3 ? mdiCheck : mdiArrowRight}
				label={saving ? 'Guardando…' : step === 3 ? 'Confirmar' : 'Continuar'}
				disabled={saving}
			/>
		</div>
	</form>
{/if}

<style>
	form {
		max-width: 540px;
	}
	fieldset {
		display: grid;
		gap: 8px;
	}
	label {
		display: grid;
		gap: 4px;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 12px;
	}
</style>
