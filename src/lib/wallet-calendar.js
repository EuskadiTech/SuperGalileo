import { activeTicket, cents } from './wallets.js';

export function localDateKey(value) {
	if (!value) return '';
	// Date-only values are calendar dates, not UTC timestamps.
	if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
		const [year, month, day] = value.split('-').map(Number);
		const date = new Date(year, month - 1, day);
		return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
			? value
			: '';
	}
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return '';
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function dailyWalletTotals(tickets) {
	const days = new Map();
	for (const ticket of tickets) {
		if (!activeTicket(ticket) || (ticket.Tipo !== 'Ingreso' && ticket.Tipo !== 'Gasto')) continue;
		const date = localDateKey(ticket.Fecha);
		if (!date) continue;
		const totals = days.get(date) ?? { ingresos: 0, gastos: 0 };
		if (ticket.Tipo === 'Ingreso') totals.ingresos += cents(ticket.Monto);
		else totals.gastos += cents(ticket.Monto);
		days.set(date, totals);
	}
	return days;
}

export function activityLevel(totals, maximum) {
	const amount = Math.max(0, totals.ingresos + totals.gastos);
	if (!amount || maximum <= 0) return 0;
	return Math.min(4, Math.ceil((amount / maximum) * 4));
}

export function calendarDays(year, month) {
	const first = new Date(year, month, 1);
	const count = new Date(year, month + 1, 0).getDate();
	const offset = (first.getDay() + 6) % 7;
	return [
		...Array(offset).fill(null),
		...Array.from({ length: count }, (_, i) => {
			const date = new Date(year, month, i + 1);
			return { key: localDateKey(date), day: i + 1 };
		})
	];
}
