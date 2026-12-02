<script>
	import SvgIcon from '@jamescoyle/svelte-icon';
	import { mdiLink } from '@mdi/js';

	let {
		href = undefined,
		onclick = undefined,
		icon = mdiLink,
		title = '',
		subtitle = '',
		iconColor = '#714b67',
		iconBackground = '#f2eaf1',
		selected = false
	} = $props();
</script>

<a class="operation-card card" class:selected aria-selected={selected} {href} {onclick}>
	<span
		class="operation-symbol"
		aria-hidden="true"
		style:color={iconColor}
		style:background={iconBackground}
	>
		<SvgIcon type="mdi" path={icon} size={24} />
	</span>
	<span class="operation-copy">
		<strong>{title}</strong>
		<small>{subtitle}</small>
	</span>
</a>

<style>
	.operation-card {
		display: flex;
		min-height: 68px;
		align-items: center;
		gap: 0.7rem;
		margin: 0;
		transition:
			border-color 0.15s,
			background 0.15s;
	}
	.operation-card:hover {
		border-color: #c8b7c4;
		background: #fcf9fb;
	}
	.operation-symbol {
		display: grid;
		width: 37px;
		height: 37px;
		flex: 0 0 37px;
		place-items: center;
		border-radius: 4px;
		font-size: 0.63rem;
		font-weight: 750;
        border: 1px solid #b4b4b4;
	}
	.operation-copy {
		display: grid;
		min-width: 0;
		gap: 0.18rem;
	}
	.operation-copy strong {
		font-size: 0.82rem;
		font-weight: 650;
	}
	.operation-copy small {
		color: var(--muted);
		font-size: 0.72rem;
	}
	.card.selected {
		border-color: #046a00 !important;
		background: #b3ffb0 !important;
	}
	.card:hover {
		border-color: #6a5700;
		background: #ffe6b0;
	}
	.card.selected {
		box-shadow: inset 0 0 0 1px var(--accent);
	}
</style>
