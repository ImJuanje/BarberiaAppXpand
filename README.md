# BarbeiaAppXpand (demo)

Web de barbería con reserva online, tarjeta de fidelización y panel del barbero.
HTML, CSS y JS sin framework · Netlify Functions · Netlify Blobs.

## Publicar
1. Sube esta carpeta a un repositorio de GitHub (**privado** recomendado).
2. En Netlify: *Add new project → Import from Git* y elige el repo.
3. En *Environment variables* crea `ADMIN_PASSWORD` (clave del panel, larga). Sin ella el panel no deja entrar.
4. Despliega. Panel en `/panel.html`; pulsa **Cargar datos de ejemplo**.

Local: `npm install`, `npx netlify-cli dev` con `ADMIN_PASSWORD` en un archivo `.env`.

## Personalizar
- `public/config.js`: nombre, teléfono, dirección, horario, fotos y reseñas.
- `lib/core.js`: servicios y precios (antes del primer uso; después ya están guardados en Blobs).

## Guion de demo (5 min)
1. Web: banner, servicios, asistente.
2. Reservar una cita como cliente y abrir su tarjeta.
3. Panel: la cita sale en el calendario. Abrirla y marcar **Hecha**.
4. Recargar la tarjeta: ha sumado un sello.
5. Enseñar Avisos, Barberos (enlace directo) y Resumen.

## Antes de usarlo con clientes reales
- Datos, precios y reseñas son de ejemplo.
- Faltan los textos legales (aviso legal y privacidad).
- Una sola clave para todos los barberos; no hay cuentas individuales.
- Sin límite anti-spam en reservas y formulario.
- Toda la base de datos va en un único blob: vale para demo y poco volumen.
