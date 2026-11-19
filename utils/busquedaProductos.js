// utils/busquedaProductos.js
const ALIAS_CATEGORIAS = {
  pano: [12], panos: [12], bayeta: [12], bayetas: [12],
  recogedor: [14], recogedores: [14],
  tacho: [15], tachos: [15], buzon: [15], buzones: [15],
  bolsa: [23], bolsas: [23],
  papel: [10, 11, 25], higienico: [10], toall: [11], sabanilla: [25],
  esponja: [7], esponjas: [7], fibra: [7],
  escoba: [5], escobas: [5],
  trapeador: [9], mopa: [9],
  toalla: [26],
  dispensador: [18], dispensadores: [18],
  batea: [16], tina: [16],
};

const COLORES = [
  "amarillo", "azul", "rojo", "verde", "negro",
  "blanco", "gris", "naranja", "celeste", "marron",
];

// Texto donde se busca (igual que el front: descripción + marca + modelo)
const TEXTO = "CONCAT_WS(' ', p.descripcion, p.marca, p.modelo)";

function normalizar(texto = "") {
  return String(texto)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9.\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extraerMedidas(limpio) {
  const m = limpio.match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/);
  return m ? [Number(m[1]), Number(m[2])] : [];
}

// Regex que acepta números enteros dentro de ±1.5 del valor buscado
function regexMedida(n) {
  const lo = Math.max(Math.floor(n - 1.5), 0);
  const hi = Math.floor(n + 1.5);
  const ints = [];
  for (let i = lo; i <= hi; i++) ints.push(i);
  return `(^|[^0-9.])(${ints.join("|")})([^0-9]|$)`;
}

/**
 * Devuelve null si no hay búsqueda.
 * Si hay: { scoreSql, scoreParams, whereSql, whereParams }
 */
function construirBusqueda(searchRaw) {
  const raw = String(searchRaw || "").trim();
  const limpio = normalizar(raw);
  if (!limpio) return null;

  const tokens = limpio.split(" ").filter(Boolean).slice(0, 8);
  const palabras = tokens.filter(t => isNaN(t) && t.length > 1);
  const numeros = tokens.filter(t => !isNaN(t));
  const medidas = extraerMedidas(limpio);
  const colores = palabras.filter(p => COLORES.includes(p));
  const categorias = [...new Set(palabras.flatMap(p => ALIAS_CATEGORIAS[p] || []))];

  // ---- Coincidencia exacta de código (padre o variante) → score 1000 ----
  const EXACTO = `(p.codigo = ? OR p.codigo_modelo = ? OR EXISTS (
    SELECT 1 FROM productos vx
    WHERE vx.producto_padre_id = p.id AND vx.codigo_modelo = ?
  ))`;
  const exactoParams = [raw, raw, raw];

  // ---- Filtros duros: categoría, medidas, color ----
  const duros = [];
  const durosParams = [];

  if (categorias.length) {
    duros.push("p.categoria_id IN (?)");
    durosParams.push(categorias);
  }
  for (const m of medidas) {
    duros.push(`${TEXTO} REGEXP ?`);
    durosParams.push(regexMedida(m));
  }
  if (colores.length) {
    duros.push("(" + colores.map(() => `${TEXTO} LIKE ?`).join(" OR ") + ")");
    durosParams.push(...colores.map(c => `%${c}%`));
  }

  // ---- Puntaje ----
  const partes = [];
  const sp = [];

  if (categorias.length) {
    partes.push("IF(p.categoria_id IN (?), 300, 0)");
    sp.push(categorias);
  }
  if (medidas.length) partes.push(String(medidas.length * 150 + 200));

  for (const w of palabras) {
    partes.push(
      `IF(${TEXTO} LIKE ?, 40, 0) + IF(p.marca LIKE ?, 80, 0) + IF(p.modelo LIKE ?, 60, 0)`
    );
    sp.push(`%${w}%`, `%${w}%`, `%${w}%`);
  }
  for (const n of numeros) {
    partes.push(`IF(${TEXTO} LIKE ?, 50, 0)`);
    sp.push(`%${n}%`);
  }
  for (const c of colores) {
    partes.push(`IF(${TEXTO} LIKE ?, 30, 0)`);
    sp.push(`%${c}%`);
  }

  const suma = partes.length ? partes.join(" + ") : "0";

  return {
    scoreSql: `CASE WHEN ${EXACTO} THEN 1000 ELSE (${suma}) END`,
    scoreParams: [...exactoParams, ...sp],
    whereSql: duros.length ? `(${EXACTO} OR (${duros.join(" AND ")}))` : "1 = 1",
    whereParams: duros.length ? [...exactoParams, ...durosParams] : [],
  };
}

module.exports = { construirBusqueda };