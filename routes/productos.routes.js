// routes/productos.routes.js
const router = require("express").Router();
const controller = require("../controllers/productos.controller");
const auth = require("../middlewares/authMiddleware");
const { rolMiddleware } = require("../middlewares/rolMiddleware");

router.use(auth);

// Todos los roles de inventario pueden LISTAR
router.use(
  rolMiddleware([
    "ADMIN_COMPRAS",
    "ADMIN_VENTAS",
    "ADMIN_LOGISTICA",
    "ADMIN_CONTABILIDAD",
    "ADMIN_MAX",
  ])
);

router.get("/", controller.listarProductos);

// Solo contabilidad y Max pueden EXPORTAR
router.get(
  "/exportar",
  rolMiddleware(["ADMIN_CONTABILIDAD", "ADMIN_MAX"]),
  controller.exportarProductos
);

module.exports = router;