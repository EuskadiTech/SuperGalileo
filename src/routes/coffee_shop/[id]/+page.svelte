<script>
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { getActiveDb, safeRandomString } from '$lib/db';
	import PersonSelector from '$lib/comp/PersonSelector.svelte';
	import Button from '$lib/comp/buttons/Button.svelte';
	import CoffeeOptionPicker from '$lib/comp/coffee/CoffeeOptionPicker.svelte';
	import SvgIcon from '@jamescoyle/svelte-icon';
	import { mdiCashRegister, mdiContentSave, mdiDelete, mdiReceiptText } from '@mdi/js';
	import { changeCoffeeOrder, checkoutHref } from '$lib/wallet-coffee';
	import { balanceFor, dataOf, orderTicketKey, WALLET_PREFIX, watchWalletIndex } from '$lib/wallets';
	import {
		COFFEE_PREFIX,
		DEFAULT_COFFEE_PRICES,
		ORDER_OPTIONS,
		ORDER_STATES,
		calculateOrderPrice,
		normalizePrices,
		parseOrder,
		personIdFromValue
	} from '$lib/coffee';
	import { m } from '$lib/paraglide/messages';
	import { page } from '$app/state';
	import CoffeeOrderLayers from '$lib/comp/coffee/CoffeeOrderLayers.svelte';
	import { toast } from 'svelte5-toaster';
	import GridButton from '$lib/comp/buttons/GridButton.svelte';
	import { DEFAULT_PREFERENCES, activePersonKey, readPreferences } from '$lib/preferences';

	let id = $derived(page.params.id);
	let isNew = $derived(id === '_new');

	let dbInstance = $state(null);
	let feedback = $state({ type: 'info', message: '' });
	let selectedPerson = $state(null);
	let order = $state({});
	let orderDetails = $state({});
	let prices = $state(DEFAULT_COFFEE_PRICES);
	let debtCount = $state(null);
	let person = $state(null);
	let walletIndex = $state(null);
	let paid = $derived(walletIndex?.paidOrders.has(`${COFFEE_PREFIX}${id}`));
	let saldoMonedero = $derived(person && person._id === selectedPerson?.key && walletIndex ? balanceFor(dataOf(person), person._id, walletIndex.deltas) / 100 : null);
	let saving = $state(false);
	let personError = $state('');
	let preferences = $state({ ...DEFAULT_PREFERENCES });
	$effect(() => {
		walletIndex = null;
		if (dbInstance) return watchWalletIndex(dbInstance, (index) => (walletIndex = index), (error) => toast.error(error.message));
	});

	const defaultDetails = () => ({
		Selección: undefined,
		Tamaño: undefined,
		Temperatura: undefined,
		Leche: undefined,
		Cafeina: undefined,
		Endulzante: undefined,
		Receta: undefined
	});

	async function loadOrder() {
		if (!dbInstance) return;
		try {
			try {
				prices = normalizePrices(await dbInstance.get('config:precios_cafe'));
			} catch (error) {
				if (error.status !== 404) throw error;
			}
			if (isNew) {
				order = { Fecha: new Date().toISOString().slice(0, 10), Estado: 'Pedido', Notas: '' };
				orderDetails = defaultDetails();
				return;
			}
			const doc = await dbInstance.get(`${COFFEE_PREFIX}${id}`);
			order = { ...(doc.data || doc), _id: doc._id, _rev: doc._rev };
			console.log(order._rev)
			orderDetails = { ...defaultDetails(), ...parseOrder(order.Comanda) };
			selectedPerson = {
				key: `personas:${personIdFromValue(order.Persona)}`,
				label: order.Persona
			};
		} catch (error) {
			feedback = { type: 'error', message: `No se pudo cargar la comanda: ${error.message}` };
		}
	}

	async function countDebts(personId, paidOrders) {
		try {
			const result = await dbInstance.allDocs({
				startkey: COFFEE_PREFIX,
				endkey: `${COFFEE_PREFIX}\uffff`,
				include_docs: true
			});
			return result.rows.filter((row) => {
				const data = row.doc?.data || row.doc || {};
				return (
					!paidOrders.has(row.id) && data.Estado === 'Deuda' && personIdFromValue(data.Persona) === personIdFromValue(personId)
				);
			}).length;
		} catch (error) {
			feedback = { type: 'error', message: `No se pudieron comprobar las deudas: ${error.message}` };
		}
	}

	$effect(() => {
		const key = selectedPerson?.key;
		const db = dbInstance;
		const index = walletIndex;
		let active = true;
		person = null;
		debtCount = null;
		personError = '';
		if (key && db && index) {
			db.get(key).then((doc) => { if (active) person = doc; }).catch((error) => {
				if (active) personError = error.status === 404 ? 'No se encontró la persona seleccionada.' : `No se pudo consultar el saldo: ${error.message}`;
			});
			countDebts(key, index.paidOrders).then((count) => { if (active) debtCount = count ?? null; });
		}
		return () => { active = false; };
	});

	async function saveOrder(event) {
		event.preventDefault();
		if (saving) return;
		feedback = { type: 'info', message: '' };
		if (!walletIndex) {
			feedback = { type: 'error', message: 'Aún no se ha podido comprobar el estado de los monederos. Espera o vuelve a cargar la página.' };
			return;
		}
		if (paid) return;
		const personId = personIdFromValue(selectedPerson?.key);
		if (!personId) {
			personError = 'Elige una persona para guardar la comanda.';
			return;
		}
		if (isNew && debtCount === null) {
			personError = 'No se han podido comprobar las deudas. Espera o vuelve a cargar la página.';
			return;
		}
		if (isNew && debtCount >= 3)
			return (personError = 'Esta persona tiene tres o más comandas en deuda. No se puede guardar una nueva comanda.');
		personError = '';
		let audio;
		if (isNew && preferences.sound) {
			try {
				const AudioContext = window.AudioContext || window.webkitAudioContext;
				if (AudioContext) { audio = new AudioContext(); audio.resume().catch(() => {}); }
			} catch {}
		}
		saving = true;
		const docId = isNew ? `${COFFEE_PREFIX}${safeRandomString()}` : order._id;
		const data = {
			Fecha: order.Fecha || new Date().toISOString().slice(0, 10),
			Persona: personId,
			Comanda: JSON.stringify(orderDetails),
			Notas: order.Notas || '',
			Estado: order.Estado || 'Pedido'
		};
		try {
			const db = dbInstance;
			const doc = { _id: docId, ...(isNew ? {} : { _rev: order._rev }), data };
			if (isNew) await db.put(doc);
			else await changeCoffeeOrder(db, docId, () => db.put(doc));
			toast.success('Comanda guardada correctamente.');
			if (isNew) {
				if (preferences.vibrate && navigator.vibrate) { try { navigator.vibrate(150); } catch {} }
				if (audio) {
					try {
						const oscillator = audio.createOscillator();
						const gain = audio.createGain();
						oscillator.frequency.value = 660;
						gain.gain.setValueAtTime(0.08, audio.currentTime);
						gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.3);
						oscillator.connect(gain); gain.connect(audio.destination);
						oscillator.onended = () => audio.close();
						oscillator.start(); oscillator.stop(audio.currentTime + 0.3);
					} catch { audio.close(); }
				}
				if (preferences.overlay) { try { sessionStorage.setItem('coffee_confirmation_overlay', '1'); } catch {} }
				goto('/coffee_shop/_next')
			} else {
				goto('/coffee_shop/' + id)
			}
		} catch (error) {
			audio?.close();
			feedback = { type: 'error', message: `No se pudo guardar la comanda. Tus cambios siguen aquí. ${error.message}` };
			saving = false;
		} finally {
			saving = false;
		}
	}

	async function deleteOrder() {
		if (isNew || !walletIndex || paid || !confirm(`¿Eliminar la comanda de ${selectedPerson?.label || 'esta persona'}? Esta acción no se puede deshacer.`)) return;
		try {
			const db = dbInstance;
			const { _id, _rev } = order;
			await changeCoffeeOrder(db, _id, () => db.remove({ _id, _rev }));
			goto('/coffee_shop');
		} catch (error) {
			feedback = { type: 'error', message: `No se pudo eliminar la comanda: ${error.message}` };
		}
	}

	onMount(() => {
		try {
			dbInstance = getActiveDb();
			const key = activePersonKey();
			if (dbInstance && key) readPreferences(dbInstance, key).then((value) => preferences = value).catch((error) => {
				feedback = { type: 'error', message: `No se pudieron cargar tus preferencias: ${error.message}` };
			});
		} catch (error) {
			toast.error(error.message);
		}
	});
	$effect(() => {
		if (dbInstance && id) {
			loadOrder();
			saving = false;
			window.dispatchEvent(new CustomEvent('sidebar-closed'));
		}
	});
</script>

{#if feedback.message}
	<p class="status-banner {feedback.type}" role="alert">{feedback.message}</p>
{/if}

{#if dbInstance && paid}
	<p>Esta comanda ya está cobrada.</p>
	<Button type="link" href={`/wallets/${encodeURIComponent(orderTicketKey(`${COFFEE_PREFIX}${id}`).slice(WALLET_PREFIX.length))}`} icon={mdiReceiptText} label="Ver ticket" />
{:else if dbInstance}
	<form class="formflex" onsubmit={saveOrder}>
		{#if !isNew}
			<fieldset style="padding: 0;">
				<legend>Vista rapida</legend>
				<CoffeeOrderLayers order={orderDetails} size={256} />
			</fieldset>
		{/if}
		{#if !isNew}
			<fieldset>
				<legend>Datos del pedido</legend>
				<label>
					<b>Fecha</b>
					<input type="date" bind:value={order.Fecha} required readonly />
				</label>
				<label>
					<b>Estado</b>
					<select bind:value={order.Estado}>
						{#each ORDER_STATES as state}
							<option value={state}>{state}</option>
						{/each}
					</select>
				</label>
			</fieldset>
		{/if}
		<fieldset style="max-width: 400px;">
			<legend>Detalle de la comanda</legend>
			<PersonSelector required closeOnSelect={preferences.closeGroup} bind:selected={selectedPerson} />
			{#if personError}<p class="status-banner error" role="alert">{personError}</p>{/if}
			<hr style="margin: 10px auto; max-width: 75%; border-top: 3px dashed #000;" />
			{#each Object.entries(ORDER_OPTIONS) as [key, { options, fieldIcon, icon }]}
				<label>
					<CoffeeOptionPicker
						label={key}
						{options}
						{fieldIcon}
						{icon}
						closeOnSelect={preferences.closeGroup}
						bind:selected={orderDetails[key]}
					/>
				</label>
			{/each}
			<p class="price">
				Total: <strong>
					{(calculateOrderPrice(orderDetails, prices) / 100).toFixed(2)} €
				</strong>
			</p>
			<details>
				<summary>Notas</summary>
				<textarea bind:value={order.Notas} rows="4" placeholder="Notas adicionales..."></textarea>
			</details>
			<hr style="margin: 10px auto; max-width: 75%; border: 2.5px dashed #000;" />
			<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 5px; margin-bottom: 15px 15px 0;">
				<!-- If saldo < precio, show the amount of debt (delta) -->
				{#if saldoMonedero !== null && saldoMonedero < calculateOrderPrice(orderDetails, prices) / 100}
					<div
						class="debt-warning"
						style="display: flex; flex-direction: column; align-items: center; border: 1px solid #ccc; padding: 5px; border-radius: 5px; gap: 5px"
					>
						<b>Saldo insuficiente</b>
						<small>
							Producirá deuda a no ser que se pague {(
								calculateOrderPrice(orderDetails, prices) / 100 -
								saldoMonedero
							).toFixed(2)} €
						</small>
					</div>
				{/if}
				{#if debtCount >= 3}
					<div
						class="debt-warning"
						style="display: flex; flex-direction: column; align-items: center; border: 1px solid #ccc; padding: 5px; border-radius: 5px; gap: 5px"
					>
						<b>Bloqueo de comanda por deuda</b>
						<small>{debtCount} comandas en deuda</small>
					</div>
				{/if}
			</div>
			<div class="hero3 grid">
				<GridButton type="submit" label={saving ? 'Guardando...' : 'Guardar'} icon={mdiContentSave} disabled={saving} />
				{#if !isNew && order._id && walletIndex}
					<GridButton type="link" href={checkoutHref(order._id)} icon={mdiCashRegister} label="Cobrar comanda" />
					<GridButton
						type="action"
						label="Eliminar"
						icon={mdiDelete}
						background="#9f1a1a"
						onclick={deleteOrder}
					/>
				{/if}
			</div>
		</fieldset>
	</form>
{:else}
	<div class="no-db-warning">
		Configura una base de datos activa en <a href="/settings/database">Ajustes de Base de Datos</a>.
	</div>
{/if}

<style>
	fieldset {
		width: 100%;
		max-width: 200px;
		background-color: white;
	}
	legend{
		background-color: white;
		padding: 0 5px;
	}
	.formflex {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 15px;
		background-color: wheat;
		height: 100%;
		padding: 15px;
		overflow-y: auto;
	}
	@media print {
		.formflex {
			background-color: transparent;
		}
	}
	label {
		display: block;
		margin-bottom: 7.5px;
	}
	label b {
		display: block;
		margin-bottom: 4px;
	}
	select,
	input,
	textarea {
		width: 100%;
	}
	.form-actions {
		display: flex;
		gap: 10px;
		margin-top: 20px;
		flex-wrap: wrap;
	}
	.price {
		font-size: 1.2rem;
		text-align: right;
		border-top: 1px solid #ddd;
		padding-top: 12px;
	}
	.status-banner,
	.no-db-warning {
		padding: 12px;
		border-radius: 5px;
		margin-bottom: 15px;
	}
	.status-banner.success {
		background: #d9f7dd;
		color: #124218;
	}
	.status-banner.warning,
	.no-db-warning {
		background: #fff4cc;
		color: #5b4200;
	}
	.debt-warning {
		background: #c72323;
		color: #fff;
	}
	.status-banner.error {
		background: #ffe1e1;
		color: #6f1111;
	}
</style>
