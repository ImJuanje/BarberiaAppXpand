export const $ = s => document.querySelector(s);
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fechaBonita = f => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });

export async function api(accion, datos = {}) {
  const clave = sessionStorage.getItem('clave') || '';
  const r = await fetch('/api', { method: 'POST', headers: { 'content-type': 'application/json', 'x-clave': encodeURIComponent(clave) },
    body: JSON.stringify({ accion, datos }) });
  const j = await r.json().catch(() => ({ error: 'No se ha podido conectar' }));
  if (!r.ok || j.error) throw Object.assign(new Error(j.error || 'Error'), { status: r.status });
  return j;
}

export const enlace = (pagina, clave, valor) => new URL(`${pagina}?${clave}=${encodeURIComponent(valor)}`, location.href).href;
export const whatsapp = (tel, msg) => `https://wa.me/${tel.length === 9 ? '34' + tel : tel}?text=${encodeURIComponent(msg)}`;
