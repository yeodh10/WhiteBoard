import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";

const PORT = process.env.PORT || 3001;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN }));

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: CLIENT_ORIGIN },
});

io.on("connection", (socket) => {
  console.log(`[connect] ${socket.id} (clients: ${io.engine.clientsCount})`);

  // 새 도형 추가: 보낸 사람을 제외한 모두에게 그대로 중계한다.
  socket.on("shape:add", (payload) => {
    console.log(`[shape:add] from ${socket.id} -> ${payload?.shape?.id}`);
    socket.broadcast.emit("shape:add", payload);
  });

  socket.on("disconnect", (reason) => {
    console.log(`[disconnect] ${socket.id} (${reason})`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Whiteboard server listening on http://localhost:${PORT}`);
});
