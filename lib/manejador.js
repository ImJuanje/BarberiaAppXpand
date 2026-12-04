import { nuevaDB, ejecutar, Fallo } from './core.js';

const json = (datos, status = 200) => Response.json(datos, { status, headers: { 'cache-control': 'no-store' } });

export const crearManejador = (abrir, esClave) => async req => {
  if (req.method !== 'POST') return json({ error: 'Usa POST' }, 405);
  try {
    const { accion, datos = {} } = await req.json().catch(() => { throw new Fallo('Petición no válida'); });
    const clave = decodeURIComponent(req.headers.get('x-clave') || '');
    const store = abrir();
    // Escritura condicional: si alguien guardó entre medias, se relee y se repite.
    // Así dos personas no pueden quedarse el mismo hueco.
    for (let intento = 0; intento < 6; intento++) {
      const actual = await store.getWithMetadata('db', { type: 'json' });
      const db = actual?.data ?? nuevaDB();
      const { respuesta, escribe } = ejecutar(db, accion, datos, esClave(clave));
      if (!escribe) return json(respuesta);
      const { modified } = await store.setJSON('db', db, actual ? { onlyIfMatch: actual.etag } : { onlyIfNew: true });
      if (modified) return json(respuesta);
    }
    throw new Fallo('Hay mucho movimiento, inténtalo otra vez', 503);
  } catch (e) {
    if (e instanceof Fallo) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Error del servidor' }, 500);
  }
};
