import { $, esc, api, enlace, whatsapp } from './comun.js';
import cfg from './config.js';

document.querySelectorAll('.nombre').forEach(e => e.textContent = cfg.nombre);
$('#lema').textContent = cfg.lema;
$('#direccion').textContent = cfg.direccion;
$('#horario').textContent = cfg.horario;
$('#tel').textContent = cfg.telefono;
$('#tel').href = 'tel:' + cfg.telefono;
$('#mapa').href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(cfg.direccion);
$('#wa').href = whatsapp(cfg.telefono, 'Hola, quería preguntaros una cosa');
$('#lista-resenas').innerHTML = cfg.resenas.map(r => `<figure class="resena"><div class="estrellas" aria-label="${r.nota} de 5">${'★'.repeat(r.nota)}</div><p>${esc(r.texto)}</p><figcaption class="persona"><span class="avatar">${esc(r.nombre[0])}</span>${esc(r.nombre)}</figcaption></figure>`).join('');
$('#fotos').innerHTML = (cfg.fotos.length ? cfg.fotos.map(f => `<div class="foto"><img src="${esc(f)}" alt="Trabajo de la barbería" loading="lazy"></div>`) : Array(4).fill('<div class="foto hueco">Tu foto aquí</div>')).join('');

const form = $('#reserva'), horas = $('#horas');
let info = null, hora = '', pedido = 0;
form.fecha.min = form.fecha.value = new Date().toLocaleDateString('sv-SE');

async function cargarHoras() {
  hora = '';
  const n = ++pedido;
  horas.textContent = 'Buscando huecos…';
  try {
    const r = await api('huecos', { servicioId: form.servicioId.value, barberoId: form.barberoId.value, fecha: form.fecha.value });
    if (n !== pedido) return;
    horas.innerHTML = r.huecos.map(h => `<button type="button" class="sec">${h}</button>`).join('') || 'No quedan huecos ese día, prueba otro.';
  } catch (e) { horas.textContent = e.message; }
}
horas.onclick = e => {
  if (e.target.tagName !== 'BUTTON') return;
  hora = e.target.textContent;
  horas.querySelectorAll('button').forEach(b => b.classList.toggle('sel', b === e.target));
};
// Tira de próximos 14 días
const tira = $('#dias');
const marcarDia = () => tira.querySelectorAll('button').forEach(b => b.classList.toggle('sel', b.dataset.f === form.fecha.value));
tira.innerHTML = Array.from({ length: 14 }, (_, i) => {
  const d = new Date(); d.setDate(d.getDate() + i);
  return `<button type="button" data-f="${d.toLocaleDateString('sv-SE')}">${d.toLocaleDateString('es-ES', { weekday: 'short' })}<strong>${d.getDate()}</strong>${d.toLocaleDateString('es-ES', { month: 'short' })}</button>`;
}).join('');
tira.onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  form.fecha.value = b.dataset.f; marcarDia(); cargarHoras();
};
marcarDia();
[form.servicioId, form.barberoId].forEach(c => c.onchange = cargarHoras);
form.fecha.onchange = () => { marcarDia(); cargarHoras(); };

form.onsubmit = async e => {
  e.preventDefault();
  const out = $('#resultado');
  if (!hora) return void (out.textContent = 'Elige una hora.');
  const boton = e.submitter; boton.disabled = true;
  try {
    const d = Object.fromEntries(new FormData(form));
    const r = await api('reservar', { ...d, hora, consiente: form.consiente.checked });
    out.innerHTML = `<p><strong>¡Reservado a las ${hora}!</strong> Guarda estos enlaces:</p>
      <p><a href="${esc(enlace('cita.html', 't', r.cita))}">Cambiar o cancelar mi cita</a></p>
      ${r.tarjeta ? `<p><a href="${esc(enlace('tarjeta.html', 't', r.tarjeta))}">Mi tarjeta de fidelización</a></p>` : '<p class="suave">¿No tienes a mano tu tarjeta? Pídesela a tu barbero.</p>'}`;
    await cargarHoras();
  } catch (err) { out.textContent = err.message; if (err.status === 409) cargarHoras(); }
  boton.disabled = false;
};

$('#form-contacto').onsubmit = async e => {
  e.preventDefault();
  const f = e.target;
  try { await api('contacto', Object.fromEntries(new FormData(f))); f.reset(); $('#enviado').textContent = 'Mensaje enviado. Te respondemos pronto.'; }
  catch (err) { $('#enviado').textContent = err.message; }
};

try {
  info = await api('info');
  $('#lista-servicios').innerHTML = info.servicios.map(s => `<div class="linea-precio"><div><h3>${esc(s.nombre)}</h3><small>${s.min} min</small></div><i></i><strong>${s.precio} €</strong></div>`).join('');
  form.servicioId.innerHTML = info.servicios.map(s => `<option value="${esc(s.id)}">${esc(s.nombre)} · ${s.precio} €</option>`).join('');
  form.barberoId.innerHTML = info.barberos.map(b => `<option value="${esc(b.id)}">${esc(b.nombre)}</option>`).join('');
  // Enlace directo por barbero: ?barbero=alex
  const directo = new URLSearchParams(location.search).get('barbero');
  if (info.barberos.some(b => b.id === directo)) { form.barberoId.value = directo; $('#reservar').scrollIntoView(); }
  cargarHoras();
} catch (e) { $('#lista-servicios').textContent = e.message; }

// Asistente de respuestas predefinidas
const temas = [
  ['Precios', /preci|cuest|vale|cu[aá]nto/i, () => info ? info.servicios.map(s => `${s.nombre}: ${s.precio} €`).join(' · ') : 'Mira la sección de servicios.'],
  ['Horario', /horario|abr|cerr|hora/i, () => cfg.horario],
  ['Dónde estáis', /d[oó]nde|direcci|ubica|llegar/i, () => cfg.direccion],
  ['Reservar', /reserv|cita|turno|hueco/i, () => { $('#reservar').scrollIntoView(); return 'Te llevo al formulario: elige servicio, barbero y hora.'; }],
  ['Tarjeta', /tarjeta|fidel|gratis|sello/i, () => 'Cada 10 cortes, 1 gratis. La tarjeta se crea con tu primera reserva.'],
];
const decir = (t, yo) => { const d = document.createElement('div'); d.className = 'msg' + (yo ? ' yo' : ''); d.textContent = t; $('#msgs').append(d); $('#msgs').scrollTop = 1e6; };
const responder = q => { decir(q, true); const t = temas.find(t => t[0] === q) || temas.find(t => t[1].test(q)); decir(t ? t[2]() : `Eso mejor te lo contamos por teléfono o WhatsApp: ${cfg.telefono}`); };
$('#rapidas').innerHTML = temas.map(t => `<button type="button" class="sec">${t[0]}</button>`).join('');
$('#rapidas').onclick = e => e.target.tagName === 'BUTTON' && responder(e.target.textContent);
$('#preguntar').onsubmit = e => { e.preventDefault(); const q = e.target.q.value.trim(); if (q) responder(q); e.target.reset(); };
$('#abrir-chat').onclick = () => { $('#chat').hidden = !$('#chat').hidden; if (!$('#msgs').children.length) decir('¡Hola! Soy el asistente. ¿Qué necesitas?'); };
