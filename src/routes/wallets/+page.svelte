<script>
	import { getContext } from 'svelte';
	import {
		mdiChevronLeft,
		mdiChevronRight,
		mdiReceiptText,
		mdiTrendingUp,
		mdiTrendingDown,
		mdiWalletOutline,
		mdiCalendarMonth
	} from '@mdi/js';
	import SvgIcon from '@jamescoyle/svelte-icon';
	import {
		activityLevel,
		calendarDays,
		dailyWalletTotals,
		localDateKey
	} from '$lib/wallet-calendar';
	import Button from '$lib/comp/buttons/Button.svelte';
	import {
		activeTicket,
		balanceFor,
		cents,
		dataOf,
		euro,
		personKey,
		PERSON_PREFIX,
		readPrefix,
		visiblePerson,
		WALLET_PREFIX,
		walletIndex
	} from '$lib/wallets';

	const getDb = getContext('wallet-db');
	const dateTime = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'short' });
	let people = $state(new Map());
	let tickets = $state([]);
	let error = $state('');
	let ready = $state(false);
	let ticketsReady = $state(false);
	const now = new Date();
	let month = $state(new Date(now.getFullYear(), now.getMonth(), 1));
	let selected = $state(localDateKey(now));
	const weekdays = [
		['Lun', 'lunes'],
		['Mar', 'martes'],
		['Mié', 'miércoles'],
		['Jue', 'jueves'],
		['Vie', 'viernes'],
		['Sáb', 'sábado'],
		['Dom', 'domingo']
	];
	const todayKey = localDateKey(now);
	const fullDate = new Intl.DateTimeFormat('es-ES', { dateStyle: 'full' });
	let dailyTotals = $derived(dailyWalletTotals(tickets));
	let days = $derived(calendarDays(month.getFullYear(), month.getMonth()));
	let maxActivity = $derived(
		Math.max(
			0,
			...days.filter(Boolean).map((day) => {
				const totals = dailyTotals.get(day.key);
				return totals ? totals.ingresos + totals.gastos : 0;
			})
		)
	);
	let selectedTotals = $derived(dailyTotals.get(selected) ?? { ingresos: 0, gastos: 0 });
	let monthName = $derived(month.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }));
	let selectedDate = $derived(
		new Date(...selected.split('-').map((value, index) => Number(value) - (index === 1 ? 1 : 0)))
	);
	let selectedTickets = $derived(
		tickets
			.filter((ticket) => !ticket.Archivado && localDateKey(ticket.Fecha) === selected)
			.sort((a, b) => String(b.Fecha || '').localeCompare(String(a.Fecha || '')))
	);
	let index = $derived(walletIndex(tickets));
	let balance = $derived(
		Array.from(people).reduce(
			(total, [id, person]) =>
				total + (visiblePerson(person) ? balanceFor(person, id, index.deltas) : 0),
			0
		)
	);
	let totals = $derived.by(() => {
		const today = new Date();
		today.setHours(0, 0, 0, 0);
		const yesterday = new Date(today);
		yesterday.setDate(yesterday.getDate() - 1);
		const tomorrow = new Date(today);
		tomorrow.setDate(tomorrow.getDate() + 1);
		const result = { Ingreso: [0, 0], Gasto: [0, 0] };
		for (const ticket of tickets) {
			if (!activeTicket(ticket) || !Object.hasOwn(result, ticket.Tipo)) continue;
			const date = new Date(ticket.Fecha);
			if (date >= today && date < tomorrow) result[ticket.Tipo][0] += cents(ticket.Monto);
			else if (date >= yesterday && date < today) result[ticket.Tipo][1] += cents(ticket.Monto);
		}
		return result;
	});

	$effect(() => {
		const db = getDb();
		let active = true;
		let peopleRequest = 0;
		let ticketsRequest = 0;
		async function reloadPeople() {
			const request = ++peopleRequest;
			try {
				const { rows } = await readPrefix(db, PERSON_PREFIX);
				if (!active || request !== peopleRequest) return;
				people = new Map(rows.map(({ id, doc }) => [id, dataOf(doc)]));
				ready = true;
			} catch (failure) {
				if (active && request === peopleRequest) error = failure.message;
			}
		}
		async function reloadTickets() {
			const request = ++ticketsRequest;
			try {
				const { rows } = await readPrefix(db, WALLET_PREFIX);
				if (!active || request !== ticketsRequest) return;
				tickets = rows.map(({ id, doc }) => ({ ...dataOf(doc), _id: id }));
				ticketsReady = true;
			} catch (failure) {
				if (active && request === ticketsRequest) error = failure.message;
			}
		}
		const feed = db.changes({ since: 'now', live: true });
		feed
			.on('change', ({ id }) => {
				if (id.startsWith(PERSON_PREFIX)) reloadPeople();
				else if (id.startsWith(WALLET_PREFIX)) reloadTickets();
			})
			.on('error', (failure) => {
				if (active) error = failure.message;
			});
		reloadPeople();
		reloadTickets();
		return () => {
			active = false;
			feed.cancel();
		};
	});

	function changeMonth(offset) {
		month = new Date(month.getFullYear(), month.getMonth() + offset, 1);
		selected = localDateKey(month);
	}

	function describeDay(day, totals) {
		const date = new Date(month.getFullYear(), month.getMonth(), day.day);
		const level = activityLevel(totals, maxActivity);
		const activity = level
			? `actividad ${['', 'baja', 'moderada', 'alta', 'muy alta'][level]}`
			: 'sin actividad';
		return `${fullDate.format(date)}. ${activity}. Ingresos ${euro(totals.ingresos)}. Gastos ${euro(totals.gastos)}. Diferencia ${euro(totals.ingresos - totals.gastos)}.`;
	}

	function personName(id) {
		return people.get(personKey(id))?.Nombre || id;
	}
	function dateLabel(value) {
		const date = new Date(value);
		return Number.isNaN(date.getTime()) ? 'Sin fecha' : dateTime.format(date);
	}
</script>

<div class="history">
	<header class="intro">
		<div>
			<p class="eyebrow">MONEDEROS <span aria-hidden="true">/</span> HISTORIAL</p>
			<h2>Historial de movimientos</h2>
			<p class="intro-copy">Una mirada clara a la actividad de tus monederos.</p>
		</div>
		<div class="intro-icon" aria-hidden="true">
			<SvgIcon type="mdi" path={mdiCalendarMonth} size="30" />
		</div>
	</header>
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	<section class="metrics" aria-label="Resumen de monederos">
		{#each [['Ingreso', 'Ingresos hoy', mdiTrendingUp, 'income'], ['Gasto', 'Gastos hoy', mdiTrendingDown, 'expense']] as [type, label, icon, className]}
			<div class="metric {className}">
				<div class="metric-heading">
					<span>{label}</span><span class="metric-icon" aria-hidden="true"
						><SvgIcon type="mdi" path={icon} size="21" /></span
					>
				</div>
				<strong>{ticketsReady ? euro(totals[type][0]) : '—'}</strong>
				<small>Ayer: {ticketsReady ? euro(totals[type][1]) : '—'}</small>
			</div>
		{/each}
		<div class="metric balance">
			<div class="metric-heading">
				<span>Saldo total visible</span><span class="metric-icon" aria-hidden="true"
					><SvgIcon type="mdi" path={mdiWalletOutline} size="21" /></span
				>
			</div>
			<strong>{ready && ticketsReady ? euro(balance) : '—'}</strong>
			<small>Monederos visibles</small>
		</div>
	</section>

	{#if ticketsReady}
		<section class="calendar-card" aria-label="Calendario de movimientos">
			<div class="calendar-header">
				<div>
					<p class="section-kicker">ACTIVIDAD DIARIA</p>
					<h3>Tu calendario</h3>
					<p class="section-copy">Selecciona un día para consultar sus movimientos.</p>
				</div>
				<div class="month-navigation" aria-label="Navegar por meses">
					<button
						class="month-button"
						type="button"
						aria-label="Mes anterior"
						onclick={() => changeMonth(-1)}
						><SvgIcon type="mdi" path={mdiChevronLeft} size="24" /></button
					>
					<strong aria-live="polite">{monthName}</strong>
					<button
						class="month-button"
						type="button"
						aria-label="Mes siguiente"
						onclick={() => changeMonth(1)}
						><SvgIcon type="mdi" path={mdiChevronRight} size="24" /></button
					>
				</div>
			</div>
			<div
				class="legend"
				aria-label="La intensidad del color indica la actividad relativa dentro del mes"
			>
				<span>Actividad del mes</span>
				<span class="legend-scale" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
				<span>De menor a mayor</span>
			</div>
			<p class="explanation">
				Los totales incluyen ingresos y gastos completados, incluidos los archivados. Las
				transferencias no afectan a la diferencia.
			</p>
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				class="calendar-scroll"
				tabindex="0"
				role="region"
				aria-label="Calendario, desplázate horizontalmente para ver todos los días"
			>
				<div class="calendar" aria-label={monthName}>
					{#each weekdays as [shortName, name]}<span class="weekday" aria-label={name}
							>{shortName}</span
						>{/each}
					{#each days as day}
						{#if day}
							{@const dayTotals = dailyTotals.get(day.key) ?? { ingresos: 0, gastos: 0 }}
							<button
								type="button"
								class="day level-{activityLevel(dayTotals, maxActivity)}"
								class:selected={selected === day.key}
								aria-pressed={selected === day.key}
								aria-label={describeDay(day, dayTotals)}
								aria-current={day.key === todayKey ? 'date' : undefined}
								aria-controls="daily-movements"
								onclick={() => (selected = day.key)}
							>
								<span class="day-top"
									><strong>{day.day}</strong>{#if day.key === todayKey}<span class="today">Hoy</span
										>{/if}</span
								>
								<span class="day-details" aria-hidden="true">
									<span class="amount-line"
										><span>Ingresos</span><b>{euro(dayTotals.ingresos)}</b></span
									>
									<span class="amount-line"><span>Gastos</span><b>{euro(dayTotals.gastos)}</b></span
									>
									<span class="amount-line difference"
										><span>Diferencia</span><b>{euro(dayTotals.ingresos - dayTotals.gastos)}</b
										></span
									>
								</span>
							</button>
						{:else}<span aria-hidden="true"></span>{/if}
					{/each}
				</div>
			</div>
			<p class="scroll-hint">
				Desliza para ver la semana completa <span aria-hidden="true">→</span>
			</p>
		</section>
		<section class="details-card" id="daily-movements" aria-labelledby="selected-day">
			<div class="details-heading">
				<div>
					<p class="section-kicker">DETALLE DEL DÍA</p>
					<h3 id="selected-day">{fullDate.format(selectedDate)}</h3>
					<p class="section-copy">
						{selectedTickets.length}
						{selectedTickets.length === 1 ? 'movimiento visible' : 'movimientos visibles'}
					</p>
				</div>
				<div class="daily-summary" aria-label="Diferencia del día">
					<span>Diferencia del día</span><strong
						>{euro(selectedTotals.ingresos - selectedTotals.gastos)}</strong
					>
				</div>
			</div>
			{#if selectedTickets.length}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div
					class="table-scroll"
					role="region"
					aria-label="Movimientos del día. Desplázate horizontalmente para ver todas las columnas"
					tabindex="0"
				>
					<table class="movement-table">
						<caption>Movimientos del {fullDate.format(selectedDate)}</caption>
						<thead>
							<tr>
								<th scope="col">Hora</th>
								<th scope="col">Movimiento</th>
								<th scope="col">Monedero</th>
								<th scope="col">Destino</th>
								<th scope="col">Método</th>
								<th scope="col">Estado</th>
								<th scope="col"><span class="visually-hidden">Ticket</span></th>
							</tr>
						</thead>
						<tbody>
							{#each selectedTickets as item (item._id)}
								<tr>
									<td>{dateLabel(item.Fecha)}</td>
									<th scope="row">{item.Tipo} · {euro(cents(item.Monto))}</th>
									<td>{personName(item.Persona)}</td>
									<td>{item.PersonaDestino ? personName(item.PersonaDestino) : '—'}</td>
									<td>{item.Metodo}</td>
									<td>{item.Estado}{item.Archivado ? ' · Archivado' : ''}</td>
									<td
										><Button
											type="link"
											href={`/wallets/${encodeURIComponent(item._id.slice(WALLET_PREFIX.length))}`}
											icon={mdiReceiptText}
											label="Ver ticket"
										/></td
									>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}
				<div class="empty-state">
					<span class="empty-icon" aria-hidden="true"
						><SvgIcon type="mdi" path={mdiReceiptText} size="26" /></span
					>
					<div>
						<strong>Sin movimientos visibles</strong>
						<p>No hay movimientos visibles en esta fecha.</p>
					</div>
				</div>
			{/if}
		</section>
	{:else if !error}
		<p>Cargando movimientos…</p>
	{/if}
</div>

<style>
	.history {
		max-width: 1440px;
		margin: 20px auto 48px;
		color: #172338;
	}
	.intro {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		margin-bottom: 22px;
	}
	.intro h2 {
		margin: 7px 0 8px;
		text-align: left;
		font-size: clamp(1.7rem, 3vw, 2.35rem);
		letter-spacing: -0.04em;
	}
	.eyebrow,
	.section-kicker {
		color: #405681;
		font-size: 0.7rem;
		font-weight: 800;
		letter-spacing: 0.13em;
		margin: 0;
	}
	.intro-copy,
	.section-copy {
		color: #526176;
		margin: 0;
		font-size: 0.94rem;
		line-height: 1.4;
	}
	.intro-icon,
	.metric-icon,
	.empty-icon {
		display: grid;
		place-items: center;
		flex-shrink: 0;
		border-radius: 14px;
	}
	.intro-icon {
		width: 55px;
		height: 55px;
		color: #355bb4;
		background: #eef2ff;
	}
	.error {
		padding: 14px;
		border-radius: 10px;
		color: #842626;
		background: #fff0ee;
	}
	.metrics {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 14px;
		margin-bottom: 22px;
	}
	.metric {
		border: 1px solid #e3e9f2;
		border-radius: 16px;
		padding: 18px 20px;
		background: #fff;
		box-shadow: 0 5px 18px #2534520a;
	}
	.metric-heading {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
		color: #46546b;
		font-size: 0.87rem;
		font-weight: 700;
	}
	.metric-icon {
		width: 38px;
		height: 38px;
	}
	.income .metric-icon {
		color: #0a7352;
		background: #e5f6ed;
	}
	.expense .metric-icon {
		color: #a54439;
		background: #fff0eb;
	}
	.balance .metric-icon {
		color: #425fb3;
		background: #edf1ff;
	}
	.metric strong {
		display: block;
		margin: 14px 0 8px;
		font-size: clamp(1.5rem, 2.5vw, 2rem);
		font-weight: 800;
		letter-spacing: -0.04em;
		overflow-wrap: anywhere;
	}
	.metric small {
		display: block;
		color: #536176;
		font-size: 0.8rem;
	}
	.calendar-card,
	.details-card {
		background: #fff;
		border: 1px solid #e1e7ef;
		border-radius: 18px;
		box-shadow: 0 7px 24px #2534520b;
		padding: 24px;
		margin-bottom: 18px;
	}
	.calendar-header,
	.details-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 16px;
	}
	.calendar-header h3,
	.details-heading h3 {
		font-size: 1.35rem;
		letter-spacing: -0.025em;
		margin: 7px 0;
	}
	.details-heading h3 {
		line-height: 1.25;
	}
	.month-navigation {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 4px;
		border: 1px solid #dce4f0;
		border-radius: 12px;
	}
	.month-navigation strong {
		min-width: 155px;
		color: #22334f;
		text-align: center;
		font-size: 0.94rem;
	}
	.month-button {
		display: grid;
		place-items: center;
		width: 42px;
		height: 42px;
		padding: 0;
		border: 0;
		border-radius: 9px;
		color: #304768;
		background: #f1f4f9;
	}
	.month-button:hover {
		background: #e3eaf5;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
		color: #43546b;
		font-size: 0.78rem;
		font-weight: 700;
		margin: 22px 0 8px;
	}
	.legend-scale {
		display: flex;
		gap: 3px;
	}
	.legend-scale i {
		width: 15px;
		height: 15px;
		border-radius: 4px;
		border: 1px solid #728eaa55;
	}
	.legend-scale i:nth-child(1),
	.level-0 {
		background: #f7f9fc;
	}
	.legend-scale i:nth-child(2),
	.level-1 {
		background: #eff8f4;
	}
	.legend-scale i:nth-child(3),
	.level-2 {
		background: #dcf3e9;
	}
	.legend-scale i:nth-child(4),
	.level-3 {
		background: #c5ebdb;
	}
	.legend-scale i:nth-child(5),
	.level-4 {
		background: #a9dfc9;
	}
	.explanation {
		color: #536176;
		font-size: 0.8rem;
		line-height: 1.4;
		margin: 0 0 16px;
	}
	.calendar-scroll {
		overflow-x: auto;
		border-radius: 8px;
	}
	.calendar {
		display: grid;
		grid-template-columns: repeat(7, minmax(130px, 1fr));
		gap: 7px;
	}
	.weekday {
		padding: 8px 0 10px;
		color: #516179;
		text-align: center;
		font-size: 0.78rem;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}
	.day {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		padding: 12px;
		border: 1px solid #dce7e4;
		border-radius: 12px;
		color: #172b32;
		text-align: left;
		cursor: pointer;
		font-size: 0.75rem;
		font-weight: 400;
	}
	.day:hover {
		border-color: #458a70;
		box-shadow: inset 0 0 0 1px #458a70;
	}
	.day.selected {
		border-color: #244fbb;
		box-shadow: inset 0 0 0 2px #244fbb;
	}
	.day:focus-visible,
	.month-button:focus-visible,
	.calendar-scroll:focus-visible {
		outline: 3px solid #174fbc;
		outline-offset: 3px;
	}
	.day-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 4px;
	}
	.day-top strong {
		font-size: 1.65rem;
		font-weight: 800;
		letter-spacing: -0.04em;
	}
	.today {
		padding: 4px 6px;
		border-radius: 6px;
		background: #fff;
		color: #244f87;
		font-size: 0.65rem;
		font-weight: 800;
	}
	.day-details {
		display: grid;
		gap: 6px;
		margin-top: 0;
		padding-top: 12px;
	}
	.amount-line {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 3px;
		line-height: 1.15;
	}
	.amount-line span {
		color: #405660;
	}
	.amount-line b {
		color: #182d36;
		font-variant-numeric: tabular-nums;
		overflow-wrap: anywhere;
	}
	.difference {
		border-top: 1px solid #94b9aa;
		padding-top: 6px;
	}
	.scroll-hint {
		display: none;
		color: #536176;
		font-size: 0.78rem;
		margin: 10px 0 0;
	}
	.details-heading {
		margin-bottom: 18px;
	}
	.daily-summary {
		padding: 12px 16px;
		min-width: 160px;
		border-radius: 12px;
		background: #eff4ff;
		color: #254780;
	}
	.daily-summary span {
		display: block;
		font-size: 0.75rem;
		font-weight: 700;
	}
	.daily-summary strong {
		display: block;
		margin-top: 5px;
		font-size: 1.3rem;
	}
	.table-scroll {
		max-width: 100%;
		overflow-x: auto;
		border: 1px solid #dce4ee;
		border-radius: 12px;
	}
	.table-scroll:focus-visible {
		outline: 3px solid #174fbc;
		outline-offset: 3px;
	}
	.movement-table {
		width: 100%;
		min-width: 760px;
		border-collapse: collapse;
		text-align: left;
	}
	.movement-table caption {
		padding: 12px 16px;
		color: #41516a;
		background: #f6f8fc;
		text-align: left;
		font-weight: 700;
	}
	.movement-table thead {
		color: #34445e;
		background: #edf2f8;
	}
	.movement-table th,
	.movement-table td {
		padding: 11px 14px;
		border-bottom: 1px solid #e6ebf2;
		vertical-align: middle;
		white-space: nowrap;
	}
	.movement-table th {
		font-size: 0.82rem;
	}
	.movement-table tbody th {
		color: #172338;
		font-size: 0.88rem;
	}
	.movement-table tbody tr:hover {
		background: #f7f9fc;
	}
	.movement-table tbody tr:last-child th,
	.movement-table tbody tr:last-child td {
		border-bottom: 0;
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
	.scroll-hint {
		color: #536176;
		font-size: 0.78rem;
		margin: 10px 0 0;
	}
	.empty-state {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 18px;
		border: 1px dashed #cad5e3;
		border-radius: 12px;
		background: #f8fafc;
	}
	.empty-icon {
		width: 42px;
		height: 42px;
		color: #53709b;
		background: #eaf0f8;
	}
	.empty-state strong {
		font-size: 0.95rem;
	}
	.empty-state p {
		color: #536176;
		font-size: 0.85rem;
		margin: 5px 0 0;
	}
	@media (max-width: 700px) {
		.metrics {
			grid-template-columns: 1fr;
			gap: 8px;
		}
		.metric {
			padding: 14px 16px;
		}
		.metric strong {
			margin: 8px 0;
		}
		.calendar-card,
		.details-card {
			padding: 16px;
		}
		.month-navigation {
			width: 100%;
			justify-content: space-between;
		}
		.month-navigation strong {
			min-width: 0;
		}
		.scroll-hint {
			display: block;
		}
	}
	@media (forced-colors: active) {
		.day.selected {
			outline: 3px solid Highlight;
			outline-offset: -4px;
		}
		.day:focus-visible,
		.month-button:focus-visible {
			outline-color: Highlight;
		}
	}
</style>
