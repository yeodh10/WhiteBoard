import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";

// Phase 4: 방(room) + canvas:sync 지원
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

// ===== 방별 도형 상태 (메모리) =====
// roomId -> Map(shapeId -> shape)
const rooms = new Map();

function getRoom(roomId) {
  if (!rooms.has(roomId)) rooms.set(roomId, new Map());
  return rooms.get(roomId);
}

io.on("connection", (socket) => {
  console.log(`[connect] ${socket.id} (clients: ${io.engine.clientsCount})`);

  // 방 입장: 해당 방의 현재 전체 상태를 입장한 사람에게만 보낸다.
  socket.on("join", ({ room }) => {
    const roomId = room || "default";
    socket.join(roomId);
    socket.data.room = roomId;

    const store = getRoom(roomId);
    socket.emit("canvas:sync", { shapes: [...store.values()] });
    console.log(`[join] ${socket.id} -> room "${roomId}" (shapes: ${store.size})`);
  });

  // 새 도형 추가: 상태에 저장 + 같은 방의 나머지에게 중계
  socket.on("shape:add", (payload) => {
    const roomId = socket.data.room;
    if (!roomId || !payload?.shape) return;
    getRoom(roomId).set(payload.shape.id, payload.shape);
    socket.to(roomId).emit("shape:add", payload);
  });

  // 도형 이동/변경: 저장된 도형에 병합 + 중계
  socket.on("shape:update", (payload) => {
    const roomId = socket.data.room;
    if (!roomId || !payload?.id) return;
    const store = getRoom(roomId);
    const existing = store.get(payload.id);
    if (existing) store.set(payload.id, { ...existing, ...payload });
    socket.to(roomId).emit("shape:update", payload);
  });

  // 도형 삭제: 상태에서 제거 + 중계
  socket.on("shape:delete", (payload) => {
    const roomId = socket.data.room;
    if (!roomId || !payload?.id) return;
    getRoom(roomId).delete(payload.id);
    socket.to(roomId).emit("shape:delete", payload);
  });

  socket.on("disconnect", (reason) => {
    console.log(`[disconnect] ${socket.id} (${reason})`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Whiteboard server listening on http://localhost:${PORT}`);
});
