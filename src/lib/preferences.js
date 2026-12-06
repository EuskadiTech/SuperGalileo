export const DEFAULT_PREFERENCES = Object.freeze({ closeGroup: false, vibrate: false, sound: false, overlay: false });

export function normalizePreferences(value = {}) {
	return Object.fromEntries(Object.keys(DEFAULT_PREFERENCES).map((key) => [key, value[key] === true]));
}

export function preferenceId(personId) {
	return `preferences:${personId.replace(/^personas:/, '')}`;
}

export async function readPreferences(db, personId) {
	try {
		const doc = await db.get(preferenceId(personId));
		return normalizePreferences(doc.data);
	} catch (error) {
		if (error.status === 404) return { ...DEFAULT_PREFERENCES };
		throw error;
	}
}

export async function writePreferences(db, personId, preferences) {
	const id = preferenceId(personId);
	const previous = await db.get(id).catch((error) => {
		if (error.status === 404) return null;
		throw error;
	});
	await db.put({ ...previous, _id: id, data: normalizePreferences(preferences) });
}

export function activePersonKey() {
	const database = localStorage.getItem('active_database_id');
	return database ? localStorage.getItem(`supergalileo_person:${database}`) : null;
}

export function setActivePersonKey(personId) {
	const database = localStorage.getItem('active_database_id');
	if (!database) throw new Error('No hay una base de datos activa.');
	localStorage.setItem(`supergalileo_person:${database}`, personId);
}
