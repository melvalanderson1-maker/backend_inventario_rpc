// backend/socket.js
const { Server } = require("socket.io");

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

  io.on("connection", (socket) => {
    console.log("🔌 Cliente conectado:", socket.id);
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

module.exports = { initSocket, emitir };