<script>
	import { getContext } from 'svelte';
	import PersonAvatar from '$lib/comp/people/PersonAvatar.svelte';
	import DataListRow from '$lib/comp/DataListRow.svelte';
	import {
		balanceFor,
		dataOf,
		euro,
		PERSON_PREFIX,
		readPrefix,
		visiblePerson,
		watchWalletIndex
	} from '$lib/wallets';

	const getDb = getContext('wallet-db');
	let people = $state(null);
	let index = $state(null);
	let error = $state('');
	let balances = $derived(
		people && index
			? Array.from(people, ([id, person]) => ({
					id,
					person,
					amount: balanceFor(person, id, index.deltas)
				}))
					.filter(({ person, amount }) => visiblePerson(person) && amount > 0)
					.sort((a, b) => b.amount - a.amount)
			: []
	);
	let total = $derived(balances.reduce((sum, entry) => sum + entry.amount, 0));

	$effect(() => {
		const db = getDb();
		let active = true;
		let version = 0;
		const failed = (failure) => {
			if (active) error = failure.message;
		};
		async function reloadPeople() {
			const request = ++version;
			try {
				const { rows } = await readPrefix(db, PERSON_PREFIX);
				if (active && request === version)
					people = new Map(rows.map(({ id, doc }) => [id, dataOf(doc)]));
			} catch (failure) {
				failed(failure);
			}
		}
		const feed = db
			.changes({ since: 'now', live: true })
			.on('change', ({ id }) => {
				if (id.startsWith(PERSON_PREFIX)) reloadPeople();
			})
			.on('error', failed);
		const stop = watchWalletIndex(db, (latest) => (index = latest), failed);
		reloadPeople();
		return () => {
			active = false;
			feed.cancel();
			stop();
		};
	});
</script>

<h2>Saldos positivos</h2>
{#if error}<p role="alert">{error}</p>{/if}
{#if people && index}
	<p><strong>{euro(total)}</strong> en {balances.length} monederos visibles con saldo positivo.</p>
	<div role="table" aria-label="Saldos de monederos" class="balances">
		{#each balances as { id, person, amount } (id)}
			<DataListRow
				iconHref={`/people/${encodeURIComponent(id.slice(PERSON_PREFIX.length))}`}
				iconLabel={`Ver ${person.Nombre || id}`}
			>
				{#snippet icon()}<PersonAvatar {person} alt="" size="48px" />{/snippet}
				{#snippet content()}
					<span role="cell"><b>{person.Nombre || id}</b></span>
					<span role="cell">{person.Region || 'Sin aula'}</span>
					<span role="cell"><strong>{euro(amount)}</strong></span>
				{/snippet}
			</DataListRow>
		{/each}
	</div>
{:else if !error}
	<p>Cargando saldos…</p>
{/if}

<style>
	.balances {
		display: grid;
		gap: 8px;
	}
</style>
