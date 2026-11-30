
// services/inventario.service.js

async function calcularCostoYStock(conn, {
  producto_id,
  empresa_id,
  almacen_id,
  fabricante_id,
  cantidad,
  precio,
  tipo,
  costo_referencia
}) {

  // =========================================
  // NORMALIZAR FABRICANTE
  // =========================================
  if (
    fabricante_id === "null" ||
    fabricante_id === "" ||
    fabricante_id === undefined
  ) {
    fabricante_id = null;
  }

  // =========================================
  // BUSCAR ÚLTIMO MOVIMIENTO VALIDADO
  // =========================================
  let [[ultimo]] = await conn.query(
    `SELECT
        stock_resultante,
        costo_promedio_resultante,
        valor_stock_resultante
     FROM movimientos_inventario
     WHERE producto_id = ?
       AND empresa_id = ?
       AND almacen_id = ?
       AND (fabricante_id <=> ?)
       AND estado IN ('VALIDADO_LOGISTICA', 'APROBADO_FINAL')
     ORDER BY
       COALESCE(fecha_validacion_logistica, created_at) DESC,
       id DESC
     LIMIT 1`,
    [producto_id, empresa_id, almacen_id, fabricante_id]
  );

  // =========================================
  // FALLBACK 1: SIN FABRICANTE
  // =========================================
  if (!ultimo && fabricante_id === null) {

    console.log("⚠️ FALLBACK SIN FABRICANTE");

    [[ultimo]] = await conn.query(
      `SELECT
          stock_resultante,
          costo_promedio_resultante,
          valor_stock_resultante
       FROM movimientos_inventario
       WHERE producto_id = ?
         AND empresa_id = ?
         AND almacen_id = ?
         AND estado IN ('VALIDADO_LOGISTICA', 'APROBADO_FINAL')
       ORDER BY
         COALESCE(fecha_validacion_logistica, created_at) DESC,
         id DESC
       LIMIT 1`,
      [producto_id, empresa_id, almacen_id]
    );
  }

  // =========================================
  // FALLBACK 2: STOCK PRODUCTO
  // =========================================
  if (!ultimo) {

    const [[sp]] = await conn.query(
      `SELECT
          cantidad,
          costo_promedio,
          valor_stock
       FROM stock_producto
       WHERE producto_id = ?
         AND empresa_id = ?
         AND almacen_id = ?
         AND (fabricante_id <=> ?)
       LIMIT 1`,
      [producto_id, empresa_id, almacen_id, fabricante_id]
    );

    if (sp) {

      console.log(
        "⚠️ SIN KARDEX: usando stock_producto como saldo base"
      );

      ultimo = {
        stock_resultante: sp.cantidad,
        costo_promedio_resultante: sp.costo_promedio,
        valor_stock_resultante:
          sp.valor_stock ??
          Number(sp.cantidad) * Number(sp.costo_promedio || 0)
      };
    }
  }

  console.log("ULTIMO MOVIMIENTO ENCONTRADO:", ultimo);

  // =========================================
  // VALORES ACTUALES
  // =========================================
  let stock_actual =
    Number(ultimo?.stock_resultante) || 0;

  let costo_actual =
    Number(ultimo?.costo_promedio_resultante) || 0;

  let valor_actual =
    Number(ultimo?.valor_stock_resultante) || 0;

  console.log("STOCK ACTUAL CALCULADO:", stock_actual);
  console.log("COSTO ACTUAL:", costo_actual);
  console.log("VALOR ACTUAL:", valor_actual);

  let nuevo_stock = stock_actual;
  let nuevo_valor = valor_actual;
  let nuevo_costo = costo_actual;
  let costo_salida = costo_actual;

  // =========================================
  // NORMALIZAR ENTRADAS
  // =========================================
  cantidad = Number(cantidad) || 0;
  precio = Number(precio) || 0;

  if (cantidad <= 0) {
    throw new Error("La cantidad debe ser mayor a cero");
  }

  if (precio < 0) {
    throw new Error("El precio no puede ser negativo");
  }

  // =========================================
  // ENTRADA / SALDO INICIAL
  // =========================================
  if (tipo === "entrada" || tipo === "saldo_inicial") {

    // Mismo redondeo (8 decimales) que se guarda en la columna precio
    const precio8 = Number(precio.toFixed(8));
    const valor_entrada = cantidad * precio8;

    nuevo_stock = stock_actual + cantidad;

    nuevo_valor = valor_actual + valor_entrada;

    nuevo_costo = nuevo_stock > 0
      ? nuevo_valor / nuevo_stock
      : 0;
  }

  // =========================================
  // SALIDA
  // =========================================
  else if (tipo === "salida") {

    if (stock_actual < cantidad) {
      throw new Error("Stock insuficiente");
    }

    // Costo derivado del valor exacto (no del promedio ya redondeado)
    costo_salida = stock_actual > 0
      ? valor_actual / stock_actual
      : costo_actual;

    nuevo_stock = stock_actual - cantidad;

    // Si el stock llega a 0, el valor queda exactamente en 0
    nuevo_valor = nuevo_stock === 0
      ? 0
      : valor_actual - cantidad * costo_salida;

    nuevo_costo = costo_salida;

    if (nuevo_valor < 0 && nuevo_valor > -0.00000001) {
      nuevo_valor = 0;
    }
  }

  // =========================================
  // TRASLADO
  // =========================================
  else if (tipo === "traslado") {

    if (stock_actual < cantidad) {
      throw new Error("Stock insuficiente para traslado");
    }

    const costo = costo_referencia ?? costo_actual;

    const valor = cantidad * Number(costo);

    nuevo_stock = stock_actual - cantidad;

    nuevo_valor = valor_actual - valor;

    nuevo_costo = costo_actual;

    if (nuevo_valor < 0 && nuevo_valor > -0.00000001) {
      nuevo_valor = 0;
    }
  }

  // =========================================
  // RESULTADO FINAL
  // =========================================
  // Conservar hasta 8 decimales.
  // No utilizar 2 decimales para los cálculos internos.

  return {
    nuevo_stock: Number(nuevo_stock),

    nuevo_valor: Number(nuevo_valor.toFixed(8)),

    nuevo_costo: Number(nuevo_costo.toFixed(8)),

        costo_anterior: Number(
      (tipo === "salida" ? costo_salida : costo_actual).toFixed(8)
    )
  };
}

module.exports = {
  calcularCostoYStock
};
