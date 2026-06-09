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

  // 도형 이동/변경: 보낸 사람 제외 중계 (드래그 중 자주 호출됨)
  socket.on("shape:update", (payload) => {
    socket.broadcast.emit("shape:update", payload);
  });

  // 도형 삭제: 보낸 사람 제외 중계
  socket.on("shape:delete", (payload) => {
    console.log(`[shape:delete] from ${socket.id} -> ${payload?.id}`);
    socket.broadcast.emit("shape:delete", payload);
  });

  socket.on("disconnect", (reason) => {
    console.log(`[disconnect] ${socket.id} (${reason})`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Whiteboard server listening on http://localhost:${PORT}`);
});
