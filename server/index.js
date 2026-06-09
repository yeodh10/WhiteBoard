import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";
import { loadRoomShapes, saveShape, removeShape } from "./db.js";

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
  if (!rooms.has(roomId)) {
    // 메모리에 없으면 DB 에서 불러와 캐시한다.
    const map = new Map();
    for (const shape of loadRoomShapes(roomId)) map.set(shape.id, shape);
    rooms.set(roomId, map);
  }
  return rooms.get(roomId);
}

// ===== 방별 접속자(presence) =====
// roomId -> Map(socketId -> { id, color })
const presence = new Map();
const PALETTE = [
  "#ef4444",
  "#f59e0b",
  "#10b981",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#f97316",
];

function getPresence(roomId) {
  if (!presence.has(roomId)) presence.set(roomId, new Map());
  return presence.get(roomId);
}

function pickColor(pres) {
  const used = new Set([...pres.values()].map((u) => u.color));
  return PALETTE.find((c) => !used.has(c)) || PALETTE[pres.size % PALETTE.length];
}

function broadcastPresence(roomId) {
  io.to(roomId).emit("presence", { users: [...getPresence(roomId).values()] });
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

    // 접속자 등록 + 색상 배정
    const pres = getPresence(roomId);
    const me = { id: socket.id, color: pickColor(pres) };
    pres.set(socket.id, me);
    socket.data.color = me.color;
    socket.emit("you", me);
    broadcastPresence(roomId);

    console.log(`[join] ${socket.id} -> room "${roomId}" (shapes: ${store.size})`);
  });

  // 커서 위치: 같은 방의 나머지에게 중계
  socket.on("cursor:move", ({ x, y }) => {
    const roomId = socket.data.room;
    if (!roomId) return;
    socket.to(roomId).emit("cursor:move", { id: socket.id, x, y });
  });

  // 새 도형 추가: 상태에 저장 + 같은 방의 나머지에게 중계
  socket.on("shape:add", (payload) => {
    const roomId = socket.data.room;
    if (!roomId || !payload?.shape) return;
    getRoom(roomId).set(payload.shape.id, payload.shape);
    saveShape(roomId, payload.shape);
    socket.to(roomId).emit("shape:add", payload);
  });

  // 도형 이동/변경: 저장된 도형에 병합 + 중계
  socket.on("shape:update", (payload) => {
    const roomId = socket.data.room;
    if (!roomId || !payload?.id) return;
    const store = getRoom(roomId);
    const existing = store.get(payload.id);
    if (existing) {
      const merged = { ...existing, ...payload };
      store.set(payload.id, merged);
      saveShape(roomId, merged);
    }
    socket.to(roomId).emit("shape:update", payload);
  });

  // 도형 삭제: 상태에서 제거 + 중계
  socket.on("shape:delete", (payload) => {
    const roomId = socket.data.room;
    if (!roomId || !payload?.id) return;
    getRoom(roomId).delete(payload.id);
    removeShape(roomId, payload.id);
    socket.to(roomId).emit("shape:delete", payload);
  });

  socket.on("disconnect", (reason) => {
    const roomId = socket.data.room;
    if (roomId && presence.has(roomId)) {
      getPresence(roomId).delete(socket.id);
      socket.to(roomId).emit("cursor:leave", { id: socket.id });
      broadcastPresence(roomId);
    }
    console.log(`[disconnect] ${socket.id} (${reason})`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Whiteboard server listening on http://localhost:${PORT}`);
});
