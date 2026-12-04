const express = require("express");
const router = express.Router();
const authMiddleware = require("../middlewares/authMiddleware"); 
const { initDB } = require("../config/db");

router.use(authMiddleware);

// Lista (últimas 30 del usuario)
router.get("/", async (req, res) => {
  try {
    const db = await initDB();
    const [rows] = await db.query(
      `SELECT n.id, n.tipo, n.mensaje, n.entidad, n.entidad_id,
              UNIX_TIMESTAMP(n.created_at) AS ts, nu.leida,
              CASE
                WHEN n.tipo = 'PRODUCTO_ELIMINADO' THEN NULL
                WHEN p.id IS NULL THEN NULL
                WHEN p.producto_padre_id IS NOT NULL
                     AND (pp.id IS NULL OR pp.eliminado = 1) THEN NULL
                ELSE COALESCE(pp.id, p.id)
              END AS producto_id,
              CASE
                WHEN n.tipo = 'PRODUCTO_ELIMINADO' THEN NULL
                WHEN p.producto_padre_id IS NOT NULL
                     AND pp.id IS NOT NULL AND pp.eliminado = 0 THEN p.id
                ELSE NULL
              END AS variante_id
         FROM notificaciones_usuario nu
         JOIN notificaciones n ON n.id = nu.notificacion_id
         LEFT JOIN movimientos_inventario mi
                ON n.entidad = 'movimiento' AND mi.id = n.entidad_id
         LEFT JOIN cambios_almacen ca
                ON n.entidad = 'cambio_almacen' AND ca.id = n.entidad_id
         LEFT JOIN productos p
                ON p.eliminado = 0
               AND p.id = CASE n.entidad
                            WHEN 'producto' THEN n.entidad_id
                            WHEN 'movimiento' THEN mi.producto_id
                            WHEN 'cambio_almacen' THEN ca.producto_id
                          END
         LEFT JOIN productos pp ON pp.id = p.producto_padre_id
        WHERE nu.usuario_id = ? AND nu.oculta = 0
        ORDER BY n.id DESC
        LIMIT 30`,
      [req.user.id]
    );
    res.json(
      rows.map((r) => ({
        id: r.id,
        tipo: r.tipo,
        mensaje: r.mensaje,
        leida: r.leida,
        entidad: r.entidad,
        entidad_id: r.entidad_id,
        producto_id: r.producto_id,
        variante_id: r.variante_id,
        fecha: Number(r.ts) * 1000,
      }))
    );
  } catch (err) {
    res.status(500).json({ message: "Error al listar notificaciones" });
  }
});

// Marcar todas como leídas (POST y PATCH hacen lo mismo)
const marcarLeidas = async (req, res) => {
  try {
    const db = await initDB();
    await db.query(
      "UPDATE notificaciones_usuario SET leida = 1 WHERE usuario_id = ? AND leida = 0",
      [req.user.id]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error("❌ marcarLeidas:", err.message);
    res.status(500).json({ message: "Error" });
  }
};
router.post("/leidas", marcarLeidas);
router.patch("/leidas", marcarLeidas);

// Limpiar (solo las oculta para este usuario)
router.delete("/", async (req, res) => {
  try {
    const db = await initDB();
    await db.query(
      "UPDATE notificaciones_usuario SET oculta = 1, leida = 1 WHERE usuario_id = ?",
      [req.user.id]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: "Error" });
  }
});

module.exports = router;