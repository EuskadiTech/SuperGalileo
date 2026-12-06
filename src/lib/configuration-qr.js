export function parseConfigurationQr(contents) {
	let config;
	try { config = JSON.parse(contents); } catch { throw new Error('El código QR no contiene una configuración válida.'); }
	if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('El código QR no contiene una configuración válida.');
	const fields = ['name', 'localDatabase', 'serverUrl', 'remoteDatabase', 'username', 'password', 'encryptionKey'];
	for (const field of fields) {
		if (field in config && typeof config[field] !== 'string') throw new Error(`El campo "${field}" debe ser texto.`);
	}
	if ('syncEnabled' in config && typeof config.syncEnabled !== 'boolean') throw new Error('El campo "syncEnabled" debe ser verdadero o falso.');
	if (!['localDatabase', 'serverUrl', 'remoteDatabase'].some((field) => config[field]?.trim())) throw new Error('El QR no incluye una base de datos.');
	const localDatabase = config.localDatabase?.trim() || 'sg_local';
	let serverUrl = config.serverUrl?.trim() || '';
	if (serverUrl && !/^https?:\/\//i.test(serverUrl)) serverUrl = `https://${serverUrl}`;
	if (config.syncEnabled && (!serverUrl || !config.remoteDatabase?.trim())) throw new Error('Faltan el servidor o la base remota para sincronizar.');
	return {
		id: `db_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
		name: config.name?.trim() || localDatabase,
		localDatabase,
		serverUrl,
		remoteDatabase: config.remoteDatabase?.trim() || '',
		username: config.username?.trim() || '',
		password: config.password || '',
		encryptionKey: config.encryptionKey || '',
		syncEnabled: config.syncEnabled === true,
		lastStatus: 'Configuración creada', liveSyncRunning: false, lastSyncAt: null, lastError: ''
	};
}
