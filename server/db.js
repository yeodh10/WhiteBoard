import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.DB_PATH || join(__dirname, "whiteboard.db");

const db = new DatabaseSync(DB_PATH);

// 도형은 (room, id) 단위로 저장하고, 도형 전체를 JSON 으로 보관한다.
db.exec(`
  CREATE TABLE IF NOT EXISTS shapes (
    room TEXT NOT NULL,
    id   TEXT NOT NULL,
    data TEXT NOT NULL,
    PRIMARY KEY (room, id)
  );
`);

const selectByRoom = db.prepare("SELECT data FROM shapes WHERE room = ?");
const upsertStmt = db.prepare(
  `INSERT INTO shapes (room, id, data) VALUES (?, ?, ?)
   ON CONFLICT(room, id) DO UPDATE SET data = excluded.data`,
);
const deleteStmt = db.prepare("DELETE FROM shapes WHERE room = ? AND id = ?");

export function loadRoomShapes(room) {
  return selectByRoom.all(room).map((row) => JSON.parse(row.data));
}

export function saveShape(room, shape) {
  upsertStmt.run(room, shape.id, JSON.stringify(shape));
}

export function removeShape(room, id) {
  deleteStmt.run(room, id);
}
