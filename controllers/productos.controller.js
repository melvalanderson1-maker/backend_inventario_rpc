// controllers/productos.controller.js
const { initDB } = require("../config/db");
const { parsePagination, buildPaginationMeta } = require("../utils/pagination");
const { construirBusqueda } = require("../utils/busquedaProductos");

let pool;
(async () => (pool = await initDB()))();

// Stock total: simple → su stock; catálogo → suma de variantes (igual que compras)
const STOCK_SQL = `
  CASE
    WHEN p.es_catalogo = 1 THEN COALESCE((
      SELECT SUM(spv.cantidad)
      FROM productos pv
      JOIN stock_producto spv ON spv.producto_id = pv.id
      WHERE pv.producto_padre_id = p.id
    ), 0)
    ELSE COALESCE((
      SELECT SUM(sp0.cantidad) FROM stock_producto sp0 WHERE sp0.producto_id = p.id
    ), 0)
  END
`;

// Paso 1: filtra, busca, ordena y cuenta. Devuelve solo lo liviano.
async function buscarPagina(query, { limit, offset }) {
  const { search, tipo, categoria, stock } = query;

  const where = ["p.activo = 1", "p.eliminado = 0", "p.producto_padre_id IS NULL"];
  const whereParams = [];
  const having = [];
  const selectParams = [];

  if (tipo === "simples") where.push("p.es_catalogo = 0");
  else if (tipo === "variantes") where.push("p.es_catalogo = 1");

  if (categoria && categoria !== "todas" && !isNaN(categoria)) {
    where.push("p.categoria_id = ?");
    whereParams.push(Number(categoria));
  }

  let scoreSql = "1";
  let orderBy = "p.created_at DESC, p.id DESC";

  const busq = construirBusqueda(search);
  if (busq) {
    scoreSql = busq.scoreSql;
    selectParams.push(...busq.scoreParams);
    where.push(busq.whereSql);
    whereParams.push(...busq.whereParams);
    having.push("score >= 40");
    orderBy = "score DESC, p.created_at DESC, p.id DESC";
  }

  if (stock === "con") having.push("stock_total > 0");
  else if (stock === "sin") having.push("stock_total <= 0");

  const base = `
    SELECT
      p.id, p.codigo, p.codigo_modelo, p.modelo, p.marca, p.descripcion,
      p.created_at,
      (${scoreSql}) AS score,
      (${STOCK_SQL}) AS stock_total
    FROM productos p
    WHERE ${where.join(" AND ")}
    ${having.length ? "HAVING " + having.join(" AND ") : ""}
  `;
  const baseParams = [...selectParams, ...whereParams];

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM (${base}) t`,
    baseParams
  );

  const [filas] = await pool.query(
    `${base} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    [...baseParams, limit, offset]
  );

  return { total, filas };
}

module.exports = {
  // GET /api/productos?page=1&limit=20&search=&tipo=&categoria=&stock=
  listarProductos: async (req, res) => {
    try {
      const pag = parsePagination(req.query, { defaultLimit: 20, maxLimit: 100 });
      const { total, filas } = await buscarPagina(req.query, pag);

      if (!filas.length) {
        return res.json({
          productos: [],
          paginacion: buildPaginationMeta({ total, ...pag }),
        });
      }

      const ids = filas.map(f => f.id);

      // Paso 2: detalle pesado SOLO de los ids de esta página
      const [detalle] = await pool.query(
        `
        SELECT
          p.id, p.codigo, p.codigo_modelo, p.descripcion, p.modelo, p.marca,
          p.es_catalogo, p.categoria_id, c.nombre AS categoria_nombre, p.created_at,
          (
            SELECT JSON_ARRAYAGG(
              JSON_OBJECT(
                'id', v2.id,
                'codigo_modelo', v2.codigo_modelo,
                'stock', COALESCE((
                  SELECT SUM(sp2.cantidad)
                  FROM stock_producto sp2
                  WHERE sp2.producto_id = v2.id
                ), 0)
              )
            )
            FROM productos v2
            WHERE v2.producto_padre_id = p.id
          ) AS variantes,
          JSON_OBJECT(
            'storage_provider', img.storage_provider,
            'storage_key', img.storage_key
          ) AS imagen
        FROM productos p
        LEFT JOIN categorias c ON c.id = p.categoria_id
        LEFT JOIN (
          SELECT i1.*
          FROM imagenes i1
          INNER JOIN (
            SELECT producto_id, MIN(id) AS min_id
            FROM imagenes
            WHERE tipo = 'producto'
            GROUP BY producto_id
          ) i2 ON i1.id = i2.min_id
        ) img ON img.producto_id = p.id
        WHERE p.id IN (?)
        `,
        [ids]
      );

      // Respetar el orden (score / fecha) calculado en el paso 1
      const porId = new Map(detalle.map(d => [d.id, d]));
      const productos = filas
        .map(f => {
          const d = porId.get(f.id);
          return d ? { ...d, stock_total: Number(f.stock_total) } : null;
        })
        .filter(Boolean);

      res.json({
        productos,
        paginacion: buildPaginationMeta({ total, ...pag }),
      });
    } catch (error) {
      console.error("❌ listarProductos (general):", error);
      res.status(500).json({ error: "Error obteniendo productos" });
    }
  },

  // GET /api/productos/exportar  → mismos filtros, sin paginar (máx. 50.000)
  exportarProductos: async (req, res) => {
    try {
      const { filas } = await buscarPagina(req.query, { limit: 50000, offset: 0 });
      res.json({
        productos: filas.map(f => ({
          codigo: f.codigo,
          codigo_modelo: f.codigo_modelo,
          modelo: f.modelo,
          marca: f.marca,
          descripcion: f.descripcion,
          stock_total: Number(f.stock_total),
        })),
      });
    } catch (error) {
      console.error("❌ exportarProductos:", error);
      res.status(500).json({ error: "Error exportando productos" });
    }
  },
};