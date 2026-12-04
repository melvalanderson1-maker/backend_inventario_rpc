const { initDB } = require("../config/db");
const { emitirAUsuario } = require("../socket");
const { TODOS, DESTINOS, TEXTOS, ENTIDAD_POR_TIPO } = require("./notificaciones.config");

const etiquetaRol = (rol = "") => {
  const r = rol.replace("ADMIN_", "");
  return r.charAt(0) + r.slice(1).toLowerCase();
};

async function nombreProducto(db, productoId) {
  const [[p]] = await db.query(
    "SELECT codigo, codigo_modelo, descripcion FROM productos WHERE id = ?",
    [productoId]
  );
  if (!p) return `#${productoId}`;
  const cod = p.codigo_modelo || p.codigo;
  const desc = (p.descripcion || "").trim();
  return [cod, desc.length > 60 ? desc.slice(0, 57) + "…" : desc]
    .filter(Boolean)
    .join(" - ");
}

// Devuelve a qué producto (padre) y variante llevar el click. Null si ya no existe.
async function destinoProducto(db, productoId) {
  if (!productoId) return { producto_id: null, variante_id: null };
  const [[r]] = await db.query(
    `SELECT p.id, p.eliminado, p.producto_padre_id,
            pp.id AS padre_id, pp.eliminado AS padre_eliminado
       FROM productos p
       LEFT JOIN productos pp ON pp.id = p.producto_padre_id
      WHERE p.id = ?`,
    [productoId]
  );
  if (!r || r.eliminado) return { producto_id: null, variante_id: null };
  if (r.producto_padre_id) {
    if (!r.padre_id || r.padre_eliminado) return { producto_id: null, variante_id: null };
    return { producto_id: r.padre_id, variante_id: r.id };
  }
  return { producto_id: r.id, variante_id: null };
}

// Completa producto / cantidad a partir de movimiento, cambio o productoId
async function completarDetalle(db, d) {
  let productoId = d.productoId;

  if (d.movimiento) {
    const [[m]] = await db.query(
      "SELECT producto_id FROM movimientos_inventario WHERE id = ?",
      [d.movimiento]
    );
    if (m) productoId = productoId || m.producto_id;
  }
  if (d.cambio) {
    const [[c]] = await db.query(
      "SELECT producto_id, cantidad FROM cambios_almacen WHERE id = ?",
      [d.cambio]
    );
    if (c) {
      productoId = productoId || c.producto_id;
      if (d.cantidad === undefined) d.cantidad = c.cantidad;
    }
  }
  if (!d.producto && productoId) d.producto = await nombreProducto(db, productoId);
  if (d.motivo) d.motivo = String(d.motivo).trim().slice(0, 150);
  d.productoId = productoId || null; // para poder redirigir
  return d;
}

/**
 * notificar({ actorId, tipo, entidadId, detalle })
 * Nunca lanza error: si falla, la acción principal no se ve afectada.
 */
async function notificar({ actorId, tipo, entidadId = null, detalle = {} }) {
  try {
    const regla = DESTINOS[tipo];
    const texto = TEXTOS[tipo];
    if (!regla || !texto) return console.warn("⚠️ notificar: tipo desconocido:", tipo);

    const db = await initDB();

    const [[actor]] = await db.query(
      `SELECT u.id,
              TRIM(CONCAT_WS(' ', u.nombre, u.apellido_paterno)) AS nombre,
              r.nombre AS rol
         FROM usuarios u
         LEFT JOIN roles r ON r.id = u.rol_id
        WHERE u.id = ?`,
      [actorId]
    );
    if (!actor) return;

    const d = await completarDetalle(db, { ...detalle });

    let roles = typeof regla === "function" ? regla(actor.rol, d) : regla;
    const paraTodos = roles.includes(TODOS);
    if (!paraTodos) roles = [...new Set([...roles, "ADMIN_MAX"])];

    const [dest] = paraTodos
      ? await db.query(
          `SELECT id FROM usuarios WHERE estado = 'ACTIVO' AND id <> ?`,
          [actor.id]
        )
      : await db.query(
          `SELECT u.id FROM usuarios u
             JOIN roles r ON r.id = u.rol_id
            WHERE u.estado = 'ACTIVO' AND r.nombre IN (?) AND u.id <> ?`,
          [roles, actor.id]
        );
    if (!dest.length) return;

    const mensaje = `${actor.nombre} (${etiquetaRol(actor.rol)}) ${texto(d)}`.slice(0, 500);

    const [ins] = await db.query(
      `INSERT INTO notificaciones (tipo, entidad, entidad_id, mensaje, actor_id, actor_nombre, actor_rol)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [tipo, ENTIDAD_POR_TIPO(tipo), entidadId, mensaje, actor.id, actor.nombre, actor.rol]
    );

    await db.query(
      `INSERT INTO notificaciones_usuario (notificacion_id, usuario_id) VALUES ?`,
      [dest.map((u) => [ins.insertId, u.id])]
    );

    const dest_prod =
      tipo === "PRODUCTO_ELIMINADO"
        ? { producto_id: null, variante_id: null }
        : await destinoProducto(db, d.productoId);

    const payload = {
      id: ins.insertId,
      tipo,
      mensaje,
      fecha: Date.now(),
      leida: 0,
      entidad: ENTIDAD_POR_TIPO(tipo),
      entidad_id: entidadId,
      producto_id: dest_prod.producto_id,
      variante_id: dest_prod.variante_id,
    };
    dest.forEach((u) => emitirAUsuario(u.id, "notificacion:nueva", payload));
  } catch (err) {
    console.error("❌ notificar:", err.message);
  }
}

module.exports = { notificar };