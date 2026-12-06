import assert from 'node:assert/strict';
import test from 'node:test';
import { parseConfigurationQr } from '../src/lib/configuration-qr.js';
import { DEFAULT_PREFERENCES, readPreferences, writePreferences } from '../src/lib/preferences.js';

test('configuration QR validates types and prepares the exported database format', () => {
	const config = parseConfigurationQr(JSON.stringify({ localDatabase: 'school', serverUrl: 'school.example', remoteDatabase: 'galileo', syncEnabled: true }));
	assert.equal(config.serverUrl, 'https://school.example');
	assert.equal(config.localDatabase, 'school');
	assert.equal(config.syncEnabled, true);
	assert.throws(() => parseConfigurationQr('{bad'), /configuración válida/);
	assert.throws(() => parseConfigurationQr('{"localDatabase":42}'), /debe ser texto/);
	assert.throws(() => parseConfigurationQr('{"localDatabase":"school","syncEnabled":true}'), /Faltan/);
});

test('preferences are stored separately per person and default to the established behaviour', async () => {
	const docs = new Map();
	const db = {
		async get(id) { if (!docs.has(id)) throw Object.assign(new Error('missing'), { status: 404 }); return docs.get(id); },
		async put(doc) { docs.set(doc._id, { ...doc, _rev: '1' }); }
	};
	assert.deepEqual(await readPreferences(db, 'personas:ana'), DEFAULT_PREFERENCES);
	await writePreferences(db, 'personas:ana', { closeGroup: true, sound: true });
	assert.deepEqual(await readPreferences(db, 'personas:ana'), { closeGroup: true, sound: true, vibrate: false, overlay: false });
	assert.deepEqual(await readPreferences(db, 'personas:bea'), DEFAULT_PREFERENCES);
	await writePreferences(db, 'personas:ana', { overlay: true });
	assert.equal(docs.get('preferences:ana')._rev, '1');
	assert.equal((await readPreferences(db, 'personas:ana')).overlay, true);
});
