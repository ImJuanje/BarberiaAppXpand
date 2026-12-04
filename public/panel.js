import { $, esc, api, fechaBonita, enlace, whatsapp } from './comun.js';
import cfg from './config.js';

let db, vista = 'agenda', semana = 0, filtro = '';
const dlg = $('#dlg');
const por = (l, id) => l.find(x => x.id === id) || {};
const sumar = (f, n) => new Date(Date.parse(f) + n * 86400000).toISOString().slice(0, 10);
const opciones = (l, sel) => l.map(x => `<option value="${esc(x.id)}" ${x.id === sel ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('');
const COLORES = ['#3567a8', '#c8433a', '#2f8a5b', '#b07d1c', '#7a55a6', '#17808a'];
const color = id => COLORES[Math.max(0, db.barberos.findIndex(b => b.id === id)) % COLORES.length];
const inicial = (nombre, fondo) => `<span class="avatar"${fondo ? ` style="background:${fondo};color:#fff"` : ''}>${esc(String(nombre).charAt(0).toUpperCase())}</span>`;
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

async function cargar() { db = await api('panel'); $('#login').hidden = true; $('#app').hidden = false; pintar(); }
async function hacer(accion, datos) {
  try { const r = await api(accion, datos); dlg.close(); await cargar(); return r; }
  catch (e) { alert(e.message); }
}

const vistas = {
  agenda() {
    const hoy = db.hoy, dia = new Date(hoy + 'T12:00:00Z').getUTCDay();
    const lunes = sumar(hoy, -((dia + 6) % 7) + semana * 7);
    const fechas = Array.from({ length: 7 }, (_, i) => sumar(lunes, i));
    const visibles = db.citas.filter(c => fechas.includes(c.fecha) && c.estado !== 'cancelada' && (!filtro || c.barberoId === filtro));
    const mins = h => +h.slice(0, 2) * 60 + +h.slice(3);
    const desde = Math.floor(Math.min(...db.barberos.map(b => mins(b.inicio)), ...visibles.map(c => mins(c.hora))) / 60);
    const hasta = Math.ceil(Math.max(...db.barberos.map(b => mins(b.fin)), ...visibles.map(c => mins(c.hora) + c.min)) / 60);
    const alto = (hasta - desde) * 64;
    const cols = fechas.map(f => {
      const citas = visibles.filter(c => c.fecha === f).sort((a, b) => a.hora.localeCompare(b.hora));
      // Las citas que coinciden en el tiempo se reparten en carriles
      const grupos = []; let grupo, fin = 0;
      citas.forEach(c => {
        const ini = mins(c.hora);
        if (!grupo || ini >= fin) grupos.push(grupo = { carriles: [], citas: [] });
        let n = grupo.carriles.findIndex(l => l <= ini);
        if (n < 0) n = grupo.carriles.length;
        grupo.carriles[n] = ini + c.min; fin = Math.max(fin, ini + c.min);
        grupo.citas.push([c, n]);
      });
      const bloques = grupos.flatMap(g => g.citas.map(([c, n]) => {
        const ancho = 100 / g.carriles.length, quien = por(db.clientes, c.clienteId).nombre;
        const detalle = `${c.hora} ${quien} · ${por(db.servicios, c.servicioId).nombre} · ${por(db.barberos, c.barberoId).nombre}`;
        return `<button class="cita ${c.estado}" data-cita="${c.id}" title="${esc(detalle)}" style="--c:${color(c.barberoId)};top:${(mins(c.hora) / 60 - desde) * 64}px;height:${c.min / 60 * 64 - 2}px;left:${n * ancho}%;width:${ancho}%"><b>${c.hora} ${esc(quien)}</b>${esc(por(db.servicios, c.servicioId).nombre)}</button>`;
      })).join('');
      const d = new Date(f + 'T12:00:00');
      return `<div class="dia ${f === hoy ? 'hoy' : ''}"><header>${d.toLocaleDateString('es-ES', { weekday: 'short' })}<b>${d.getDate()}</b></header><div class="pista" style="height:${alto}px">${bloques}</div></div>`;
    });
    const deHoy = db.citas.filter(c => c.fecha === hoy && c.estado !== 'cancelada');
    const cifra = (n, t) => `<div class="cifra"><strong>${n}</strong><span>${t}</span></div>`;
    return `<h2>${new Date(hoy + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
      <div class="cifras">${cifra(deHoy.length, 'citas hoy')}${cifra(deHoy.reduce((t, c) => t + (por(db.servicios, c.servicioId).precio || 0), 0) + ' €', 'previsto hoy')}${cifra(db.avisos.length, 'clientes por avisar')}${cifra(db.clientes.length, 'clientes')}</div>
      <div class="barra"><button class="sec" data-semana="-1" aria-label="Semana anterior">‹</button><button class="sec" data-semana="0">Hoy</button><button class="sec" data-semana="1" aria-label="Semana siguiente">›</button>
      <strong>${fechaBonita(fechas[0])} a ${fechaBonita(fechas[6])}</strong>
      <select id="filtro" class="derecha" aria-label="Barbero"><option value="">Todos los barberos</option>${opciones(db.barberos, filtro)}</select>
      <button data-nueva>+ Nueva cita</button>${db.citas.length ? '' : '<button class="sec" data-ejemplo>Cargar datos de ejemplo</button>'}</div>
      <div class="agenda"><div class="semana"><div class="regla"><div class="esquina"></div>${Array.from({ length: hasta - desde }, (_, i) => `<div>${desde + i}:00</div>`).join('')}</div>${cols.join('')}</div></div>
      <div class="leyenda">${db.barberos.map(b => `<span><i style="background:${color(b.id)}"></i>${esc(b.nombre)}</span>`).join('')}</div>`;
  },
  clientes() {
    return `<h2>Clientes</h2><div class="barra"><input type="search" id="buscar" placeholder="Buscar por nombre o teléfono" aria-label="Buscar cliente" style="width:min(340px,100%)"></div><div class="rejilla">${db.clientes.map(c => {
      const suyas = db.citas.filter(x => x.clienteId === c.id).sort((a, b) => b.fecha.localeCompare(a.fecha));
      const faltas = suyas.filter(x => x.estado === 'no-presentado').length;
      const url = enlace('tarjeta.html', 't', c.token);
      return `<div class="caja ficha"><div class="persona">${inicial(c.nombre)}<div><h3 style="margin:0">${esc(c.nombre)}</h3><span class="suave">${esc(c.telefono)}${faltas ? ` · ${faltas} sin presentarse` : ''}</span></div></div>
        <p style="margin:.9rem 0 0">${c.sellos} de ${db.totalSellos} sellos${c.gratis ? ` · <strong>${c.gratis} gratis</strong>` : ''}</p><div class="progreso"><i style="width:${c.sellos / db.totalSellos * 100}%"></i></div>
        <details><summary>Historial (${suyas.length})</summary>${suyas.map(x => `<div class="suave">${x.fecha} · ${esc(por(db.servicios, x.servicioId).nombre)} · ${x.estado}</div>`).join('')}</details>
        <label>Notas<textarea rows="2" id="n-${c.id}" maxlength="500">${esc(c.notas)}</textarea></label>
        <div class="barra"><button data-notas="${c.id}">Guardar</button><button class="sec" data-sello="${c.token}">+1 sello</button>${c.gratis ? `<button class="sec" data-canjear="${c.id}">Canjear gratis</button>` : ''}
        <a class="boton sec" href="${esc(url)}" target="_blank">Tarjeta</a><a class="boton sec" target="_blank" rel="noopener" href="${esc(whatsapp(c.telefono, `Hola ${c.nombre}, esta es tu tarjeta de ${cfg.nombre}: ${url}`))}">Enviar tarjeta</a></div></div>`;
    }).join('') || '<div class="vacio">Los clientes aparecen aquí con su primera cita.</div>'}</div>`;
  },
  avisos() {
    return `<h2>Toca avisar</h2><div class="barra">Avisar si hace <input type="number" id="dias" min="1" max="365" value="${db.ajustes.diasAviso}" style="width:90px"> días o más que no vienen <button data-ajustes>Guardar</button></div>
    <p class="suave">Solo salen clientes que han dado permiso y no tienen cita pendiente. Al pulsar se abre WhatsApp con el mensaje escrito; lo envías tú.</p>
    <div class="rejilla">${db.avisos.map(a => {
      const c = por(db.clientes, a.id);
      const msg = `Hola ${c.nombre}, hace ${a.dias} días de tu último corte en ${cfg.nombre}. ¿Te guardamos hueco? Reserva aquí: ${new URL('./', location.href).href} · Si no quieres más avisos, desmárcalo en tu tarjeta: ${enlace('tarjeta.html', 't', c.token)}`;
      return `<div class="caja"><div class="persona">${inicial(c.nombre)}<h3 style="margin:0">${esc(c.nombre)}</h3></div><p>Hace ${a.dias} días de su último corte</p><div class="barra"><a class="boton" target="_blank" rel="noopener" href="${esc(whatsapp(c.telefono, msg))}">Abrir WhatsApp</a><button class="sec" data-avisado="${c.id}">Marcar avisado</button></div></div>`;
    }).join('') || '<div class="vacio">Nadie pendiente de avisar.</div>'}</div>`;
  },
  barberos() {
    return `<h2>Barberos</h2><div class="barra"><button data-barbero="">+ Nuevo barbero</button></div><div class="rejilla">${db.barberos.map(b => `<div class="caja"><div class="persona">${inicial(b.nombre, color(b.id))}<h3 style="margin:0">${esc(b.nombre)}${b.activo ? '' : ' (inactivo)'}</h3></div>
      <p>${b.dias.map(d => DIAS[d]).join(', ')}<br>${b.inicio}–${b.fin}${b.descansoInicio ? `, descanso ${b.descansoInicio}–${b.descansoFin}` : ''}</p>
      ${b.vacaciones.map(v => `<div class="suave">Vacaciones ${v.desde} → ${v.hasta}</div>`).join('')}
      <label>Enlace de reserva directa<input readonly value="${esc(enlace('./', 'barbero', b.id))}" onfocus="this.select()"></label><button data-barbero="${b.id}">Editar</button></div>`).join('')}</div>`;
  },
  resumen() {
    const bloque = (titulo, citas) => {
      const vivas = citas.filter(c => c.estado !== 'cancelada'), hechas = vivas.filter(c => c.estado === 'hecha');
      const cuenta = {};
      vivas.forEach(c => cuenta[c.servicioId] = (cuenta[c.servicioId] || 0) + 1);
      const top = Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0];
      const euros = l => l.reduce((s, c) => s + (por(db.servicios, c.servicioId).precio || 0), 0);
      return `<div class="caja"><h3>${titulo}</h3><p>Citas: ${vivas.length}<br>Hechas: ${hechas.length}<br>No presentados: ${vivas.filter(c => c.estado === 'no-presentado').length}</p>
        <div style="font:900 2.8rem var(--titular)">${euros(hechas)} €</div><span class="suave">Cobrado estimado · pendiente ${euros(vivas.filter(c => c.estado === 'pendiente'))} €</span><p>Más pedido: ${top ? esc(por(db.servicios, top[0]).nombre) : '—'}</p></div>`;
    };
    const mes = db.citas.filter(c => c.fecha.startsWith(db.hoy.slice(0, 7)) && c.estado !== 'cancelada');
    const porServicio = db.servicios.map(s => [s.nombre, mes.filter(c => c.servicioId === s.id).length]).sort((a, b) => b[1] - a[1]);
    const tope = Math.max(1, porServicio[0][1]);
    const grafica = `<div class="caja barras" style="margin-top:1rem"><h3>Citas del mes por servicio</h3>${porServicio.map(([n, v]) => `<div><span>${esc(n)}</span><div class="progreso"><i style="width:${v / tope * 100}%"></i></div><strong>${v}</strong></div>`).join('')}</div>`;
    return `<h2>Resumen</h2><div class="rejilla">${bloque('Hoy', db.citas.filter(c => c.fecha === db.hoy))}${bloque('Este mes', db.citas.filter(c => c.fecha.startsWith(db.hoy.slice(0, 7))))}</div>${grafica}<p class="suave">Estimado según precios de tarifa; no descuenta los cortes gratis.</p>`;
  },
  mensajes: () => `<h2>Mensajes</h2><div class="rejilla">${db.mensajes.map(m => `<div class="caja"><h3>${esc(m.nombre)}</h3><p>${esc(m.mensaje)}</p><span class="suave">${m.fecha} · ${esc(m.telefono)}</span></div>`).join('') || '<div class="vacio">Los mensajes del formulario de la web llegan aquí.</div>'}</div>`,
};

function pintar() {
  $('#vista').innerHTML = vistas[vista]();
  const agenda = $('.agenda'), hoy = $('.dia.hoy');
  if (agenda && hoy) agenda.scrollLeft = hoy.offsetLeft - agenda.offsetLeft - 56; // en móvil, abre por hoy
  document.querySelectorAll('#pestanas [data-v]').forEach(b => b.classList.toggle('activa', b.dataset.v === vista));
}
$('#vista').addEventListener('input', e => {
  if (e.target.id !== 'buscar') return;
  const q = e.target.value.toLowerCase();
  document.querySelectorAll('.ficha').forEach(f => f.hidden = !f.querySelector('.persona').textContent.toLowerCase().includes(q));
});

function formCita(c) {
  const cli = c ? por(db.clientes, c.clienteId) : null;
  const pendiente = !c || c.estado === 'pendiente';
  dlg.innerHTML = `<form id="f-cita"><h3>${c ? esc(cli.nombre) : 'Nueva cita'}</h3>
    ${c ? `<p class="suave">${esc(cli.telefono)} · ${c.estado}${cli.notas ? '<br>Notas: ' + esc(cli.notas) : ''}</p>` : '<label>Nombre<input name="nombre" required></label><label>Teléfono<input name="telefono" type="tel" required></label>'}
    <label>Servicio<select name="servicioId">${opciones(db.servicios, c?.servicioId)}</select></label>
    <label>Barbero<select name="barberoId">${opciones(db.barberos, c?.barberoId || filtro)}</select></label>
    <label>Día<input type="date" name="fecha" required value="${c?.fecha || db.hoy}"></label>
    <label>Hora<input type="time" name="hora" required value="${c?.hora || ''}"></label>
    <div class="barra">${pendiente ? `<button>${c ? 'Mover / guardar' : 'Crear'}</button>` : ''}
    ${c && pendiente ? '<button type="button" data-estado="hecha">Hecha</button><button type="button" class="sec" data-estado="no-presentado">No se presentó</button><button type="button" class="mal" data-estado="cancelada">Cancelar cita</button>' : ''}
    ${c && !pendiente ? '<button type="button" class="sec" data-estado="pendiente">Volver a pendiente</button>' : ''}
    ${c ? `<a class="boton sec" target="_blank" rel="noopener" href="${esc(whatsapp(cli.telefono, `Hola ${cli.nombre}, tu cita: ${fechaBonita(c.fecha)} a las ${c.hora}. Cambiar o cancelar: ${enlace('cita.html', 't', c.token)}`))}">WhatsApp</a>` : ''}
    <button type="button" class="sec" data-cerrar>Cerrar</button></div></form>`;
  dlg.querySelector('form').onsubmit = e => { e.preventDefault(); hacer('guardarCita', { ...Object.fromEntries(new FormData(e.target)), id: c?.id }); };
  dlg.querySelectorAll('[data-estado]').forEach(b => b.onclick = () => hacer('estado', { id: c.id, estado: b.dataset.estado }));
  dlg.querySelector('[data-cerrar]').onclick = () => dlg.close();
  dlg.showModal();
}

function formBarbero(b) {
  const v = b?.vacaciones || [];
  dlg.innerHTML = `<form><h3>${b ? 'Editar barbero' : 'Nuevo barbero'}</h3><label>Nombre<input name="nombre" required value="${esc(b?.nombre)}"></label>
    <div class="barra">${DIAS.map((d, i) => `<label class="casilla"><input type="checkbox" name="dias" value="${i}" ${(b?.dias || [1, 2, 3, 4, 5, 6]).includes(i) ? 'checked' : ''}>${d}</label>`).join('')}</div>
    <div class="rejilla"><label>Entrada<input type="time" name="inicio" required value="${b?.inicio || '10:00'}"></label><label>Salida<input type="time" name="fin" required value="${b?.fin || '20:00'}"></label>
    <label>Descanso desde<input type="time" name="descansoInicio" value="${b?.descansoInicio ?? '14:00'}"></label><label>Descanso hasta<input type="time" name="descansoFin" value="${b?.descansoFin ?? '16:00'}"></label></div>
    <label>Vacaciones (una por línea: 2026-08-01 2026-08-15)<textarea name="vacaciones" rows="3">${v.map(x => x.desde + ' ' + x.hasta).join('\n')}</textarea></label>
    <label class="casilla"><input type="checkbox" name="activo" ${b?.activo === false ? '' : 'checked'}>Activo</label>
    <div class="barra"><button>Guardar</button><button type="button" class="sec" data-cerrar>Cerrar</button></div></form>`;
  dlg.querySelector('[data-cerrar]').onclick = () => dlg.close();
  dlg.querySelector('form').onsubmit = e => {
    e.preventDefault();
    const f = new FormData(e.target);
    hacer('guardarBarbero', { ...Object.fromEntries(f), id: b?.id, dias: f.getAll('dias'), activo: f.has('activo'),
      vacaciones: f.get('vacaciones').split('\n').filter(l => l.trim()).map(l => { const [desde, hasta] = l.trim().split(/\s+/); return { desde, hasta: hasta || desde }; }) });
  };
  dlg.showModal();
}

$('#vista').onclick = async e => {
  const el = e.target.closest('button');
  if (!el) return;
  const d = el.dataset;
  if ('semana' in d) { semana = +d.semana ? semana + +d.semana : 0; pintar(); }
  else if ('nueva' in d) formCita();
  else if (d.cita) formCita(por(db.citas, d.cita));
  else if ('ejemplo' in d) hacer('ejemplo');
  else if (d.notas) hacer('guardarCliente', { id: d.notas, notas: $('#n-' + d.notas).value });
  else if (d.sello) { if (confirm('¿Sumar un sello? Las citas marcadas como hechas ya lo suman solas.')) hacer('sello', { token: d.sello }); }
  else if (d.canjear) { if (confirm('¿Canjear un corte gratis?')) hacer('canjear', { id: d.canjear }); }
  else if (d.avisado) hacer('avisado', { id: d.avisado });
  else if ('ajustes' in d) hacer('ajustes', { diasAviso: $('#dias').value });
  else if ('barbero' in d) formBarbero(db.barberos.find(b => b.id === d.barbero));
};
$('#vista').onchange = e => { if (e.target.id === 'filtro') { filtro = e.target.value; pintar(); } };
$('#pestanas').onclick = e => { if (e.target.dataset.v) { vista = e.target.dataset.v; cargar().catch(err => alert(err.message)); } };
$('#salir').onclick = () => { sessionStorage.removeItem('clave'); location.reload(); };

// Tras escanear el QR de una tarjeta: confirmar y sumar sello
async function escaneado() {
  const token = new URLSearchParams(location.search).get('sello');
  if (!token) return;
  history.replaceState(null, '', location.pathname);
  try {
    const t = await api('tarjeta', { token });
    if (!confirm(`¿Sumar un sello a ${t.nombre}? (lleva ${t.sellos}/${t.total})\nSi la cita ya está marcada como hecha, el sello ya está puesto.`)) return;
    const r = await hacer('sello', { token });
    if (r) alert(`${r.nombre}: ${r.sellos} sellos, ${r.gratis} gratis`);
  } catch (e) { alert(e.message); }
}

$('#login form').onsubmit = async e => {
  e.preventDefault();
  sessionStorage.setItem('clave', e.target.clave.value);
  try { await cargar(); await escaneado(); }
  catch (err) { sessionStorage.removeItem('clave'); $('#error').textContent = err.message; }
};
if (sessionStorage.getItem('clave')) cargar().then(escaneado).catch(e => $('#error').textContent = e.message);
