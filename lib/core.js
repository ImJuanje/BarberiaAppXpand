// Lógica de negocio pura: recibe la base de datos, la modifica y devuelve la respuesta.
export const SELLOS = 10; // cada 10 cortes, 1 gratis

export const nuevaDB = () => ({
  ajustes: { nombre: 'BarbeiaApp', diasAviso: 14 },
  servicios: [
    { id: 'corte', nombre: 'Corte', precio: 13, min: 30, sello: true },
    { id: 'degradado', nombre: 'Degradado', precio: 15, min: 30, sello: true },
    { id: 'corte-barba', nombre: 'Corte + barba', precio: 20, min: 60, sello: true },
    { id: 'barba', nombre: 'Arreglo de barba', precio: 9, min: 30, sello: false },
    { id: 'nino', nombre: 'Corte niño', precio: 11, min: 30, sello: true },
  ],
  barberos: [
    barberoBase('alex', 'Álex'),
    barberoBase('dani', 'Dani'),
  ],
  clientes: [], citas: [], mensajes: [],
});

function barberoBase(id, nombre) {
  return { id, nombre, activo: true, dias: [1, 2, 3, 4, 5, 6], inicio: '10:00', fin: '20:00',
    descansoInicio: '14:00', descansoFin: '16:00', vacaciones: [] };
}

export class Fallo extends Error { constructor(m, status = 400) { super(m); this.status = status; } }

const uid = () => crypto.randomUUID();
const mins = h => +h.slice(0, 2) * 60 + +h.slice(3, 5);
const hhmm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const texto = (v, max = 100) => String(v ?? '').trim().slice(0, max);
const diaSemana = f => new Date(f + 'T12:00:00Z').getUTCDay();
const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const esFecha = f => /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(Date.parse(f)) && new Date(f).toISOString().startsWith(f);
const esHora = h => /^([01]\d|2[0-3]):[0-5]\d$/.test(h);

export function ahoraMadrid(d = new Date()) {
  const s = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'short' }).format(d);
  return { fecha: s.slice(0, 10), hora: s.slice(11, 16) };
}

function telefono(v) {
  let t = String(v ?? '').replace(/\D/g, '');
  if (t.startsWith('0034')) t = t.slice(4);
  if (t.length === 11 && t.startsWith('34')) t = t.slice(2);
  if (t.length < 9 || t.length > 15) throw new Fallo('Teléfono no válido');
  return t;
}

const buscar = (lista, id, que) => {
  const x = lista.find(e => e.id === id);
  if (!x) throw new Fallo(que + ' no encontrado', 404);
  return x;
};

const solapa = (db, barberoId, fecha, ini, dur, ignorar) => db.citas.some(c =>
  c.id !== ignorar && c.barberoId === barberoId && c.fecha === fecha && c.estado !== 'cancelada' &&
  ini < mins(c.hora) + c.min && mins(c.hora) < ini + dur);

export function huecos(db, { barberoId, servicioId, fecha, ignorar }, ahora) {
  const b = buscar(db.barberos, barberoId, 'Barbero');
  const s = buscar(db.servicios, servicioId, 'Servicio');
  if (!esFecha(fecha) || !b.activo || fecha < ahora.fecha || diasEntre(ahora.fecha, fecha) > 60) return [];
  if (!b.dias.includes(diaSemana(fecha))) return [];
  if (b.vacaciones.some(v => fecha >= v.desde && fecha <= v.hasta)) return [];
  const res = [];
  for (let m = mins(b.inicio); m + s.min <= mins(b.fin); m += 30) {
    if (fecha === ahora.fecha && m <= mins(ahora.hora)) continue;
    if (b.descansoInicio && b.descansoFin && m < mins(b.descansoFin) && mins(b.descansoInicio) < m + s.min) continue;
    if (!solapa(db, barberoId, fecha, m, s.min, ignorar)) res.push(hhmm(m));
  }
  return res;
}

function cliente(db, nombre, tel) {
  const t = telefono(tel);
  let c = db.clientes.find(x => x.telefono === t);
  if (c) return { c, nuevo: false };
  if (!texto(nombre)) throw new Fallo('Falta el nombre');
  c = { id: uid(), token: uid(), nombre: texto(nombre, 60), telefono: t, notas: '', consiente: false,
    sellos: 0, gratis: 0, ultimoAviso: null };
  db.clientes.push(c);
  return { c, nuevo: true };
}

function ponerSello(c) {
  c.sellos++;
  if (c.sellos >= SELLOS) { c.sellos -= SELLOS; c.gratis++; }
}
function quitarSello(c) {
  if (c.sellos > 0) c.sellos--;
  else if (c.gratis > 0) { c.gratis--; c.sellos = SELLOS - 1; }
}

function cambiarEstado(db, cita, estado) {
  if (!['pendiente', 'hecha', 'no-presentado', 'cancelada'].includes(estado)) throw new Fallo('Estado no válido');
  const c = buscar(db.clientes, cita.clienteId, 'Cliente');
  const s = db.servicios.find(x => x.id === cita.servicioId);
  if (cita.estado === 'cancelada' && estado !== 'cancelada' &&
      solapa(db, cita.barberoId, cita.fecha, mins(cita.hora), cita.min, cita.id)) throw new Fallo('Ese hueco ya está ocupado', 409);
  if (estado === 'hecha' && !cita.sellada && s?.sello) { ponerSello(c); cita.sellada = true; }
  if (estado !== 'hecha' && cita.sellada) { quitarSello(c); cita.sellada = false; }
  cita.estado = estado;
}

const citaPublica = (db, c) => ({
  fecha: c.fecha, hora: c.hora, estado: c.estado, barberoId: c.barberoId, servicioId: c.servicioId,
  barbero: db.barberos.find(b => b.id === c.barberoId)?.nombre, servicio: db.servicios.find(s => s.id === c.servicioId)?.nombre,
});

const porToken = (lista, token) => {
  const x = token && lista.find(e => e.token === token);
  if (!x) throw new Fallo('Enlace no válido', 404);
  return x;
};
const editable = (c, ahora) => c.estado === 'pendiente' && c.fecha + c.hora > ahora.fecha + ahora.hora;

const publicas = {
  info: db => ({ ajustes: { nombre: db.ajustes.nombre }, servicios: db.servicios,
    barberos: db.barberos.filter(b => b.activo).map(({ id, nombre }) => ({ id, nombre })) }),
  huecos: (db, p, ahora) => ({ huecos: huecos(db, { ...p, ignorar: undefined }, ahora) }),
  reservar(db, p, ahora) {
    if (!huecos(db, { ...p, ignorar: undefined }, ahora).includes(p.hora)) throw new Fallo('Ese hueco ya no está libre, elige otro', 409);
    const { c, nuevo } = cliente(db, p.nombre, p.telefono);
    if (db.citas.filter(x => x.clienteId === c.id && editable(x, ahora)).length >= 3)
      throw new Fallo('Ya tienes 3 citas pendientes. Llámanos para añadir otra.');
    if (p.consiente) c.consiente = true;
    const cita = { id: uid(), token: uid(), clienteId: c.id, barberoId: p.barberoId, servicioId: p.servicioId,
      fecha: p.fecha, hora: p.hora, min: buscar(db.servicios, p.servicioId, 'Servicio').min, estado: 'pendiente', sellada: false };
    db.citas.push(cita);
    // La tarjeta solo se entrega a clientes nuevos: saber un teléfono no da acceso a la de otro.
    return { cita: cita.token, tarjeta: nuevo ? c.token : null };
  },
  verCita: (db, p, ahora) => { const c = porToken(db.citas, p.token); return { ...citaPublica(db, c), editable: editable(c, ahora) }; },
  cancelarCita(db, p, ahora) {
    const c = porToken(db.citas, p.token);
    if (!editable(c, ahora)) throw new Fallo('Esta cita ya no se puede cambiar');
    cambiarEstado(db, c, 'cancelada');
    return { ok: true };
  },
  cambiarCita(db, p, ahora) {
    const c = porToken(db.citas, p.token);
    if (!editable(c, ahora)) throw new Fallo('Esta cita ya no se puede cambiar');
    const libres = huecos(db, { barberoId: c.barberoId, servicioId: c.servicioId, fecha: p.fecha, ignorar: c.id }, ahora);
    if (!libres.includes(p.hora)) throw new Fallo('Ese hueco ya no está libre', 409);
    c.fecha = p.fecha; c.hora = p.hora;
    return { ok: true };
  },
  tarjeta(db, p) {
    const c = porToken(db.clientes, p.token);
    return { nombre: c.nombre, sellos: c.sellos, gratis: c.gratis, total: SELLOS, consiente: c.consiente };
  },
  consentimiento(db, p) { porToken(db.clientes, p.token).consiente = !!p.consiente; return { ok: true }; },
  contacto(db, p, ahora) {
    const m = { id: uid(), fecha: ahora.fecha, nombre: texto(p.nombre, 60), telefono: telefono(p.telefono), mensaje: texto(p.mensaje, 600) };
    if (!m.nombre || !m.mensaje) throw new Fallo('Rellena todos los campos');
    db.mensajes.unshift(m);
    db.mensajes.length = Math.min(db.mensajes.length, 200);
    return { ok: true };
  },
};

function paraAvisar(db, ahora) {
  return db.clientes.flatMap(c => {
    if (!c.consiente) return [];
    const suyas = db.citas.filter(x => x.clienteId === c.id);
    if (suyas.some(x => editable(x, ahora))) return [];
    const ultima = suyas.filter(x => x.estado === 'hecha').map(x => x.fecha).sort().at(-1);
    if (!ultima) return [];
    const dias = diasEntre(ultima, ahora.fecha);
    if (dias < db.ajustes.diasAviso) return [];
    if (c.ultimoAviso && diasEntre(c.ultimoAviso, ahora.fecha) < db.ajustes.diasAviso) return [];
    return [{ id: c.id, dias }];
  }).sort((a, b) => b.dias - a.dias);
}

const privadas = {
  panel: (db, p, ahora) => ({ ...db, hoy: ahora.fecha, avisos: paraAvisar(db, ahora), totalSellos: SELLOS }),
  guardarCita(db, p) {
    if (!esFecha(p.fecha) || !esHora(p.hora)) throw new Fallo('Fecha u hora no válida');
    const s = buscar(db.servicios, p.servicioId, 'Servicio');
    buscar(db.barberos, p.barberoId, 'Barbero');
    const previa = p.id ? buscar(db.citas, p.id, 'Cita') : null;
    if (previa && previa.estado !== 'pendiente') throw new Fallo('Solo se pueden mover citas pendientes');
    if (solapa(db, p.barberoId, p.fecha, mins(p.hora), s.min, p.id)) throw new Fallo('Se solapa con otra cita', 409);
    const datos = { barberoId: p.barberoId, servicioId: s.id, fecha: p.fecha, hora: p.hora, min: s.min };
    if (previa) Object.assign(previa, datos);
    else {
      const { c } = cliente(db, p.nombre, p.telefono);
      db.citas.push({ id: uid(), token: uid(), clienteId: c.id, estado: 'pendiente', sellada: false, ...datos });
    }
    return { ok: true };
  },
  estado(db, p) { cambiarEstado(db, buscar(db.citas, p.id, 'Cita'), p.estado); return { ok: true }; },
  guardarBarbero(db, p) {
    const nombre = texto(p.nombre, 40);
    if (!nombre) throw new Fallo('Falta el nombre');
    if (!esHora(p.inicio) || !esHora(p.fin) || p.inicio >= p.fin) throw new Fallo('Horario no válido');
    const hayDescanso = p.descansoInicio || p.descansoFin;
    if (hayDescanso && !(esHora(p.descansoInicio) && esHora(p.descansoFin) && p.descansoInicio < p.descansoFin))
      throw new Fallo('Descanso no válido');
    const vacaciones = (p.vacaciones || []).filter(v => esFecha(v.desde) && esFecha(v.hasta) && v.desde <= v.hasta);
    let b = p.id ? buscar(db.barberos, p.id, 'Barbero') : null;
    if (!b) { b = barberoBase(uid().slice(0, 8), nombre); db.barberos.push(b); }
    Object.assign(b, { nombre, activo: p.activo !== false, dias: (p.dias || []).map(Number), inicio: p.inicio, fin: p.fin,
      descansoInicio: p.descansoInicio || '', descansoFin: p.descansoFin || '', vacaciones });
    return { ok: true };
  },
  guardarCliente(db, p) { buscar(db.clientes, p.id, 'Cliente').notas = texto(p.notas, 500); return { ok: true }; },
  sello(db, p) { const c = porToken(db.clientes, p.token); ponerSello(c); return { nombre: c.nombre, sellos: c.sellos, gratis: c.gratis }; },
  canjear(db, p) {
    const c = buscar(db.clientes, p.id, 'Cliente');
    if (c.gratis < 1) throw new Fallo('No tiene cortes gratis');
    c.gratis--;
    return { ok: true };
  },
  avisado(db, p, ahora) { buscar(db.clientes, p.id, 'Cliente').ultimoAviso = ahora.fecha; return { ok: true }; },
  ajustes(db, p) {
    const d = Math.round(+p.diasAviso);
    if (!(d >= 1 && d <= 365)) throw new Fallo('Días no válidos');
    db.ajustes.diasAviso = d;
    return { ok: true };
  },
  ejemplo(db, p, ahora) {
    if (db.citas.length) throw new Fallo('Ya hay citas: los datos de ejemplo solo se cargan en vacío');
    const mover = n => {
      let f = new Date(Date.parse(ahora.fecha) + n * 86400000).toISOString().slice(0, 10);
      if (diaSemana(f) === 0) f = new Date(Date.parse(f) + (n < 0 ? -1 : 1) * 86400000).toISOString().slice(0, 10); // domingo cerrado
      return f;
    };
    const gente = ['Marcos Ruiz', 'Javi López', 'Sergio Gil', 'Pablo Mora', 'Hugo Sanz', 'Iván Peña'];
    gente.forEach((nombre, i) => {
      const { c } = cliente(db, nombre, '60000000' + i);
      c.consiente = true; c.sellos = [9, 4, 7, 2, 0, 5][i];
      const alta = (dias, hora, estado) => db.citas.push({ id: uid(), token: uid(), clienteId: c.id,
        barberoId: i % 2 ? 'dani' : 'alex', servicioId: i % 3 ? 'degradado' : 'corte', fecha: mover(dias), hora,
        min: 30, estado, sellada: false });
      if (i < 4) alta(i < 2 ? 0 : i - 1, ['11:00', '12:00', '17:00', '18:30'][i], 'pendiente');
      else alta(-18 - i, '10:30', 'hecha');
    });
    // Rellena la semana en curso para que el calendario se vea con actividad.
    const lunes = -((diaSemana(ahora.fecha) + 6) % 7);
    const horas = ['10:00', '11:30', '12:30', '16:00', '17:30', '19:00'];
    const servicios = ['corte', 'degradado', 'corte-barba', 'barba'];
    for (let d = 0; d < 6; d++) for (let k = 0; k < 3; k++) {
      const fecha = mover(lunes + d), hora = horas[(d + k * 2) % horas.length];
      const barberoId = (d + k) % 2 ? 'dani' : 'alex', servicio = buscar(db.servicios, servicios[(d + k) % 4], 'Servicio');
      if (solapa(db, barberoId, fecha, mins(hora), servicio.min)) continue;
      db.citas.push({ id: uid(), token: uid(), clienteId: db.clientes[(d + k) % 4].id, barberoId, servicioId: servicio.id,
        fecha, hora, min: servicio.min, estado: fecha < ahora.fecha ? 'hecha' : 'pendiente', sellada: false });
    }
    return { ok: true };
  },
};

const lectura = new Set(['info', 'huecos', 'verCita', 'tarjeta', 'panel']);

export function ejecutar(db, accion, p, esAdmin, ahora = ahoraMadrid()) {
  const publica = Object.hasOwn(publicas, accion);
  if (!publica && !Object.hasOwn(privadas, accion)) throw new Fallo('Acción desconocida', 404);
  if (!publica && !esAdmin) throw new Fallo('Clave incorrecta', 401);
  return { respuesta: (publica ? publicas : privadas)[accion](db, p, ahora), escribe: !lectura.has(accion) };
}
