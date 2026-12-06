<script>
	import Button from '$lib/comp/buttons/Button.svelte';
	import GridButton from '$lib/comp/buttons/GridButton.svelte';
	import { m } from '$lib/paraglide/messages';
	import { mdiLogin, mdiAccountGroup, mdiSchool, mdiCoffee, mdiWallet, mdiWarehouse, mdiNote, mdiStar, mdiQrcodeScan, mdiCog, mdiNotebook, mdiFood } from '@mdi/js';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { getActiveDbConfig } from '$lib/db';
	onMount(() => { if (!getActiveDbConfig()) goto('/onboarding'); });
</script>

<div class="hero3 grid">
	<GridButton type="link" href="/people" icon={mdiAccountGroup} label={m.people()} />
	<GridButton type="link" href="/coffee_shop" icon={mdiCoffee} label={m.coffee_shop()} />
	<GridButton type="link" href="/wallets" icon={mdiWallet} label={m.wallets()} />
	<GridButton type="link" href="/inventory" icon={mdiWarehouse} label="Almacén" />
	<GridButton type="link" href="/notes" icon={mdiNote} label={m.notes()} />
	<GridButton type="link" href="/settings" icon={mdiCog} label={m.settings()} />
</div>
