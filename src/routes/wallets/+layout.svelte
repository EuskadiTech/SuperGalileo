<script>
	import { onMount, setContext } from 'svelte';
	import { mdiCashRegister, mdiHistory, mdiWallet } from '@mdi/js';
	import Button from '$lib/comp/buttons/Button.svelte';
	import { getActiveDb } from '$lib/db';
	import { m } from '$lib/paraglide/messages';

	let { children } = $props();
	let db = $state(null);
	let generation = $state(0);
	let error = $state('');
	setContext('wallet-db', () => db);

	onMount(() => {
		function load() {
			generation += 1;
			db = null;
			error = '';
			try {
				db = getActiveDb();
			} catch (failure) {
				error = failure.message;
			}
		}
		load();
		window.addEventListener('database-changed', load);
		window.addEventListener('database-updated', load);
		return () => {
			window.removeEventListener('database-changed', load);
			window.removeEventListener('database-updated', load);
		};
	});
</script>

<svelte:head><title>{m.wallets()} | {m.app_name()}</title></svelte:head>
<h1>{m.wallets()}</h1>
<nav class="no-print" aria-label="Monederos">
	<Button type="link" href="/wallets" icon={mdiHistory} label="Historial" />
	<Button type="link" href="/wallets/terminal" icon={mdiCashRegister} label="Datáfono" />
	<Button type="link" href="/wallets/balances" icon={mdiWallet} label="Saldos" />
</nav>
{#if db}
	{#key generation}{@render children()}{/key}
{:else if error}
	<p role="alert">{error}</p>
{:else if generation}
	<p>
		Configura una <a href="/settings/database">base de datos activa</a> para usar los monederos.
	</p>
{/if}

<style>
	nav {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-block: 12px;
	}
</style>
