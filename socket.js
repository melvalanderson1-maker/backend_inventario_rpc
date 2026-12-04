// backend/socket.js
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");

let io = null;

function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: [
        "http://localhost:5173",
        "https://rpcinventario.gruecolimp.com",
      ],
      credentials: true,
    },
  });

  // Si trae token válido, identifica al usuario. Si no, igual conecta
  // (sigue recibiendo los eventos generales, pero no las notificaciones).
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (token) {
      try {
        const payload = jwt.verify(token, process.env.JWT_SECRET);
        socket.data.userId = payload.id;
      } catch (_) {}
    }
    next();
  });

  io.on("connection", (socket) => {
    if (socket.data.userId) socket.join(`u:${socket.data.userId}`);
    console.log("🔌 Cliente conectado:", socket.id, socket.data.userId ? `(usuario ${socket.data.userId})` : "");
    socket.on("disconnect", () => {
      console.log("🔌 Cliente desconectado:", socket.id);
    });
  });

  return io;
}

function emitir(evento, datos = {}) {
  console.log("📡 emitir:", evento);
  if (io) io.emit(evento, datos);
}

function emitirAUsuario(usuarioId, evento, datos = {}) {
  if (io) io.to(`u:${usuarioId}`).emit(evento, datos);
}

module.exports = { initSocket, emitir, emitirAUsuario };