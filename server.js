process.env.TZ = "UTC";
// backend/server.js
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");

// BD
const { initDB } = require("./config/db");
const { initSocket, emitir } = require("./socket");

// RUTAS
const pagosRoutes = require("./routes/pagos.routes");
const authRoutes = require("./routes/auth.routes");
const izipayRoutes = require("./routes/izipay.routes");
const seccionesRoutes = require("./routes/secciones.routes");
const facturasRoutes = require("./routes/facturas.routes");
const dashboardRoutes = require("./routes/inventarioDashboard.routes");
const comprasRoutes = require("./routes/compras.routes");
const productosRoutes = require("./routes/productos.routes");
const catalogosRoutes = require("./routes/catalogos.routes");


const app = express();

process.on("unhandledRejection", (reason) => {
  console.error("⚠️ Unhandled Rejection:", reason);
});
process.on("uncaughtException", (err) => {
  console.error("⚠️ Uncaught Exception:", err);
});


console.log("FRONT_URL usando:", process.env.FRONT_URL);


// CORS
const corsOptions = {
  origin: [
    "http://localhost:5173",
    "https://rpcinventario.gruecolimp.com"
  ],
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "x-session-token"]
};

app.use(cors(corsOptions));
app.options("*", cors(corsOptions));



app.use(bodyParser.json());

//  TIEMPO REAL: tras cualquier cambio exitoso en /api, avisa a los clientes
app.use((req, res, next) => {
  const esEscritura = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method);
  const ignorar =
    req.originalUrl.startsWith("/auth") ||
    req.originalUrl.startsWith("/api/notificaciones");

  if (esEscritura && !ignorar) {
    res.on("finish", () => {
      console.log("🧾", req.method, req.originalUrl, "→", res.statusCode);
      if (res.statusCode < 400) {
        emitir("productos:cambio");
        emitir("movimientos:cambio");
        emitir("stock:cambio");
        emitir("cambios_almacen:cambio");
      }
    });
  }
  next();
});

// Conexión BD
(async () => {
  try {
    const pool = await initDB();
    await pool.getConnection();
    console.log("✅ Conectado a MySQL → Base:", process.env.DB_NAME);
  } catch (err) {
    console.error("❌ Error conectando a MySQL:", err.message);
  }
})();

// 🔵 RUTAS API
app.use("/pagos", pagosRoutes);          // ESTE PRIMERO SIEMPRE
app.use("/auth", authRoutes);


app.use("/secciones", seccionesRoutes);

app.use("/facturas", facturasRoutes);


app.use("/api/dashboard", dashboardRoutes);


// ⚠ REGISTRAR RUTAS DE USUARIOS AQUÍ
app.use("/usuarios", require("./routes/usuarios.routes"));

app.use("/admin", require("./routes/admin.routes"));

// ⚠ IZIPAY DEBE IR DESPUÉS PARA NO ROMPER /pagos/yape/iniciar
app.use("/pagos/izipay", izipayRoutes);

app.use("/estudiantes", require("./routes/estudiantes.routes"));

app.use("/secretaria", require("./routes/secretaria.routes"));



// registrar rutas docentes (colócalo junto a las otras `app.use(...)`)
app.use("/docentes", require("./routes/docentes.routes"));

app.use("/api/logistica", require("./routes/logistica.routes"));
app.use("/api/contabilidad", require("./routes/contabilidad.routes"));

app.use("/api/productos", productosRoutes); // NO ELIMINAR, ES DEL INVENTARIO

app.use("/api/categorias", require("./routes/categorias.routes"));
app.use("/api/atributos", require("./routes/atributos.routes"));


app.use("/api/compras", comprasRoutes);
app.use("/api/notificaciones", require("./routes/notificaciones.routes"));
app.use("/api", catalogosRoutes);



// RUTA BASE
app.get("/", (req, res) => {
  res.json({ ok: true, msg: "Backend Universidad Quantum activo" });
});

// Puerto
const http = require("http");
const PORT = process.env.PORT || 4000;
const server = http.createServer(app);
initSocket(server);
server.listen(PORT, () => console.log(`🚀 Backend escuchando en puerto ${PORT}`));
