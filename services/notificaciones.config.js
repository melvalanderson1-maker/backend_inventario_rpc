const TODOS = "TODOS";

// A quién le llega cada tipo. ADMIN_MAX siempre recibe todo (lo agrega el servicio).
// Puede ser un array o una función (rolDelActor, detalle) => array
const DESTINOS = {
  // Productos
  PRODUCTO_CREADO: [TODOS],
  PRODUCTO_EDITADO: ["ADMIN_LOGISTICA", "ADMIN_CONTABILIDAD"],
  PRODUCTO_ELIMINADO: ["ADMIN_LOGISTICA", "ADMIN_CONTABILIDAD"],

  // Compras crea -> Logística debe validar
  MOV_ENTRADA_CREADA: ["ADMIN_LOGISTICA"],
  MOV_SALIDA_CREADA: ["ADMIN_LOGISTICA"],
  MOV_SALDO_INICIAL_CREADO: (rolActor) =>
    rolActor === "ADMIN_LOGISTICA" ? ["ADMIN_CONTABILIDAD"] : ["ADMIN_LOGISTICA"],
  MOV_CORREGIDO_COMPRAS: ["ADMIN_LOGISTICA"],

  // Logística responde
  MOV_VALIDADO_LOGISTICA: ["ADMIN_CONTABILIDAD", "ADMIN_COMPRAS"],
  MOV_RECHAZADO_LOGISTICA: ["ADMIN_COMPRAS"],
  MOV_CORREGIDO_LOGISTICA: ["ADMIN_CONTABILIDAD"],

  // Contabilidad responde
  MOV_APROBADO_FINAL: ["ADMIN_COMPRAS", "ADMIN_LOGISTICA", "ADMIN_VENTAS"],
  MOV_RECHAZADO_CONTABILIDAD: (_rol, d) =>
    d.devuelto_a === "LOGISTICA" ? ["ADMIN_LOGISTICA"] : ["ADMIN_COMPRAS"],

  // Stock y cambios de almacén
  STOCK_EMPRESA_MODIFICADO: ["ADMIN_CONTABILIDAD", "ADMIN_COMPRAS"],
  CAMBIO_ALMACEN_CREADO: (rolActor) =>
    rolActor === "ADMIN_LOGISTICA" ? ["ADMIN_CONTABILIDAD"] : ["ADMIN_LOGISTICA"],
  CAMBIO_ALMACEN_VALIDADO: ["ADMIN_COMPRAS", "ADMIN_LOGISTICA", "ADMIN_CONTABILIDAD"],
  CAMBIO_ALMACEN_RECHAZADO: ["ADMIN_COMPRAS", "ADMIN_LOGISTICA", "ADMIN_CONTABILIDAD"],
  CAMBIO_ALMACEN_REABIERTO: ["ADMIN_LOGISTICA", "ADMIN_CONTABILIDAD"],

  // Nuevos
  PRODUCTO_INACTIVADO: ["ADMIN_LOGISTICA", "ADMIN_CONTABILIDAD"],
  MOV_REENVIADO_COMPRAS: ["ADMIN_LOGISTICA"],
  MOV_DERIVADO_COMPRAS: ["ADMIN_COMPRAS"],
};

// Texto que sigue a "Juan Pérez (Compras) ..."
const TEXTOS = {
  PRODUCTO_CREADO: (d) => `creó el producto «${d.producto}»`,
  PRODUCTO_EDITADO: (d) => `editó el producto «${d.producto}»`,
  PRODUCTO_ELIMINADO: (d) => `eliminó el producto «${d.producto}»`,

  MOV_ENTRADA_CREADA: (d) =>
    `registró una entrada de ${d.cantidad} und. de «${d.producto}». Pendiente de tu validación`,
  MOV_SALIDA_CREADA: (d) =>
    `registró una salida de ${d.cantidad} und. de «${d.producto}». Pendiente de tu validación`,
  MOV_SALDO_INICIAL_CREADO: (d) =>
    `registró el saldo inicial de «${d.producto}» (${d.cantidad} und.). Pendiente de validación`,
  MOV_CORREGIDO_COMPRAS: (d) =>
    `corrigió el movimiento #${d.movimiento} de «${d.producto}». Pendiente de tu validación`,

  MOV_VALIDADO_LOGISTICA: (d) =>
    `validó el movimiento #${d.movimiento} de «${d.producto}». Pendiente de aprobación final`,
  MOV_RECHAZADO_LOGISTICA: (d) =>
    `rechazó el movimiento #${d.movimiento} de «${d.producto}»${d.motivo ? `: ${d.motivo}` : ""}`,
  MOV_CORREGIDO_LOGISTICA: (d) =>
    `corrigió el movimiento #${d.movimiento} de «${d.producto}». Pendiente de aprobación final`,

  MOV_APROBADO_FINAL: (d) =>
    `aprobó el movimiento #${d.movimiento} de «${d.producto}». El stock ya fue actualizado`,
  MOV_RECHAZADO_CONTABILIDAD: (d) =>
    `rechazó el movimiento #${d.movimiento} de «${d.producto}»${d.motivo ? `: ${d.motivo}` : ""}`,

  STOCK_EMPRESA_MODIFICADO: (d) => `modificó la empresa del stock de «${d.producto}»`,
  CAMBIO_ALMACEN_CREADO: (d) => `solicitó un cambio de almacén de «${d.producto}» (${d.cantidad} und.)`,
  CAMBIO_ALMACEN_VALIDADO: (d) => `validó el cambio de almacén de «${d.producto}»`,
  CAMBIO_ALMACEN_RECHAZADO: (d) =>
    `rechazó el cambio de almacén #${d.cambio} de «${d.producto}»${d.motivo ? `: ${d.motivo}` : ""}`,
  CAMBIO_ALMACEN_REABIERTO: (d) =>
    `reabrió el cambio de almacén #${d.cambio} de «${d.producto}»${d.motivo ? `: ${d.motivo}` : ""}`,

  PRODUCTO_INACTIVADO: (d) => `inactivó el producto «${d.producto}»`,
  MOV_REENVIADO_COMPRAS: (d) =>
    `reenvió el movimiento #${d.movimiento} de «${d.producto}». Pendiente de tu validación`,
  MOV_DERIVADO_COMPRAS: (d) =>
    `derivó a Compras el movimiento #${d.movimiento} de «${d.producto}»${d.motivo ? `: ${d.motivo}` : ""}`,
};

const ENTIDAD_POR_TIPO = (tipo) =>
  tipo.startsWith("PRODUCTO") ? "producto" : tipo.startsWith("CAMBIO") ? "cambio_almacen" : "movimiento";

module.exports = { TODOS, DESTINOS, TEXTOS, ENTIDAD_POR_TIPO };