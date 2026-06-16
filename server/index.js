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
  // 페이로드 크기 상한(저장형 XSS/메모리 남용 방지). 도형 1개는 수백 바이트면 충분.
  maxHttpBufferSize: 16 * 1024,
});

// ===== 메시지 검증 =====
const SHAPE_KINDS = new Set(["rect", "circle"]);
const MAX_COLOR_LEN = 32; // "#rrggbb" / "rgba(...)" 정도면 충분
const MAX_ID_LEN = 64; // crypto.randomUUID() 는 36자
const MAX_COORD = 1e6; // 좌표/크기의 합리적 상한
// 업데이트로 변경 가능한 필드 화이트리스트(id 는 불변).
const UPDATABLE_FIELDS = ["x", "y", "width", "height", "color"];

function isFiniteNumber(v) {
  return typeof v === "number" && Number.isFinite(v);
}

function inCoordRange(v) {
  return isFiniteNumber(v) && Math.abs(v) <= MAX_COORD;
}

function isValidId(v) {
  return typeof v === "string" && v.length > 0 && v.length <= MAX_ID_LEN;
}

function isValidColor(v) {
  return typeof v === "string" && v.length > 0 && v.length <= MAX_COLOR_LEN;
}

// shape:add 전체 도형 검증(필수 필드·타입·크기). 통과 시 정규화된 도형만 반환.
function sanitizeShape(shape) {
  if (!shape || typeof shape !== "object") return null;
  if (!isValidId(shape.id)) return null;
  if (!SHAPE_KINDS.has(shape.kind)) return null;
  if (!inCoordRange(shape.x) || !inCoordRange(shape.y)) return null;
  if (!inCoordRange(shape.width) || !inCoordRange(shape.height)) return null;
  if (!isValidColor(shape.color)) return null;
  return {
    id: shape.id,
    kind: shape.kind,
    x: shape.x,
    y: shape.y,
    width: shape.width,
    height: shape.height,
    color: shape.color,
  };
}

// shape:update 의 변경 필드만 화이트리스트 기준으로 추려 검증한다.
function sanitizeUpdate(payload) {
  const patch = {};
  for (const key of UPDATABLE_FIELDS) {
    if (!(key in payload)) continue;
    const val = payload[key];
    if (key === "color") {
      if (!isValidColor(val)) return null;
    } else if (!inCoordRange(val)) {
      return null;
    }
    patch[key] = val;
  }
  return patch;
}

// ===== 메시지 레이트리밋(소켓별 토큰 버킷) =====
const RATE_LIMITS = {
  // event -> { capacity(버스트 허용량), refillPerSec(초당 보충) }
  "cursor:move": { capacity: 60, refillPerSec: 60 },
  default: { capacity: 40, refillPerSec: 20 },
};

function allow(socket, event) {
  const cfg = RATE_LIMITS[event] || RATE_LIMITS.default;
  const now = Date.now();
  const buckets = socket.data.buckets || (socket.data.buckets = {});
  let b = buckets[event];
  if (!b) {
    b = buckets[event] = { tokens: cfg.capacity, last: now };
  }
  b.tokens = Math.min(
    cfg.capacity,
    b.tokens + ((now - b.last) / 1000) * cfg.refillPerSec,
  );
  b.last = now;
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}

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
  socket.on("cursor:move", (payload) => {
    const roomId = socket.data.room;
    if (!roomId) return;
    if (!allow(socket, "cursor:move")) return;
    const x = payload?.x;
    const y = payload?.y;
    if (!isFiniteNumber(x) || !isFiniteNumber(y)) return;
    socket.to(roomId).emit("cursor:move", { id: socket.id, x, y });
  });

  // 새 도형 추가: 검증 통과한 도형만 저장 + 같은 방의 나머지에게 중계
  socket.on("shape:add", (payload) => {
    const roomId = socket.data.room;
    if (!roomId) return;
    if (!allow(socket, "shape:add")) return;
    const shape = sanitizeShape(payload?.shape);
    if (!shape) return;
    getRoom(roomId).set(shape.id, shape);
    saveShape(roomId, shape);
    socket.to(roomId).emit("shape:add", { shape });
  });

  // 도형 이동/변경: 허용 필드만 병합(id 불변) + 중계
  socket.on("shape:update", (payload) => {
    const roomId = socket.data.room;
    if (!roomId || !isValidId(payload?.id)) return;
    if (!allow(socket, "shape:update")) return;
    const store = getRoom(roomId);
    const existing = store.get(payload.id);
    if (!existing) return;
    const patch = sanitizeUpdate(payload);
    if (!patch) return;
    // id 는 기존 도형의 키로 고정(덮어쓰기/필드 오염 방지).
    const merged = { ...existing, ...patch, id: existing.id };
    store.set(existing.id, merged);
    saveShape(roomId, merged);
    socket.to(roomId).emit("shape:update", { ...patch, id: existing.id });
  });

  // 도형 삭제: 상태에서 제거 + 중계
  socket.on("shape:delete", (payload) => {
    const roomId = socket.data.room;
    if (!roomId || !isValidId(payload?.id)) return;
    if (!allow(socket, "shape:delete")) return;
    getRoom(roomId).delete(payload.id);
    removeShape(roomId, payload.id);
    socket.to(roomId).emit("shape:delete", { id: payload.id });
  });

  socket.on("disconnect", (reason) => {
    const roomId = socket.data.room;
    if (roomId && presence.has(roomId)) {
      const pres = getPresence(roomId);
      pres.delete(socket.id);
      socket.to(roomId).emit("cursor:leave", { id: socket.id });
      // 마지막 사용자가 나가면 방의 메모리(접속자·도형 캐시)를 정리한다.
      // 도형은 DB 에 영속되므로 다음 입장 시 getRoom 이 다시 불러온다.
      if (pres.size === 0) {
        presence.delete(roomId);
        rooms.delete(roomId);
      } else {
        broadcastPresence(roomId);
      }
    }
    console.log(`[disconnect] ${socket.id} (${reason})`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Whiteboard server listening on http://localhost:${PORT}`);
});
