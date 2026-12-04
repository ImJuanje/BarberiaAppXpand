import { getStore } from '@netlify/blobs';
import { timingSafeEqual, createHash } from 'node:crypto';
import { crearManejador } from '../../lib/manejador.js';

const hash = s => createHash('sha256').update(s).digest();

export default crearManejador(
  () => getStore({ name: 'barbeia', consistency: 'strong' }),
  clave => {
    const real = process.env.ADMIN_PASSWORD;
    return !!real && !!clave && timingSafeEqual(hash(clave), hash(real));
  },
);

export const config = { path: '/api' };
