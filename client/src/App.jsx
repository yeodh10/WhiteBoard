import { useEffect, useRef, useState } from "react";
import { socket } from "./socket";
import { getRoomId } from "./room";
import Toolbar from "./components/Toolbar";
import Canvas from "./components/Canvas";
import "./App.css";

export default function App() {
  const roomRef = useRef(getRoomId());
  const room = roomRef.current;

  const [connected, setConnected] = useState(socket.connected);
  const [tool, setTool] = useState("select"); // select | rect | circle
  const [color, setColor] = useState("#378ADD");
  const [shapes, setShapes] = useState([]);
  const [selectedId, setSelectedId] = useState(null);

  // presence(접속자) + 다른 사람 커서
  const [users, setUsers] = useState([]);
  const [cursors, setCursors] = useState({}); // socketId -> {x,y}
  const [myId, setMyId] = useState(null);
  const lastCursorSent = useRef(0);

  // 연결 상태 + 방 입장
  useEffect(() => {
    function onConnect() {
      console.log("connected", socket.id, "room:", room);
      setConnected(true);
      setMyId(socket.id);
      // 연결(및 재연결)될 때마다 방에 입장
      socket.emit("join", { room });
    }
    function onDisconnect(reason) {
      console.log("disconnected", reason);
      setConnected(false);
      // 끊기면 다른 사람 커서/접속자 정리 (재연결 시 다시 받음)
      setCursors({});
      setUsers([]);
    }

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.connect();

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.disconnect();
    };
  }, [room]);

  // 원격에서 들어오는 도형 이벤트 수신
  useEffect(() => {
    function onSync({ shapes: incoming }) {
      // 신규 접속 시 방의 전체 상태로 교체
      setShapes(incoming);
    }
    function onRemoteAdd({ shape }) {
      setShapes((prev) =>
        prev.some((s) => s.id === shape.id) ? prev : [...prev, shape],
      );
    }
    function onRemoteUpdate({ id, x, y }) {
      setShapes((prev) =>
        prev.map((s) => (s.id === id ? { ...s, x, y } : s)),
      );
    }
    function onRemoteDelete({ id }) {
      setShapes((prev) => prev.filter((s) => s.id !== id));
      setSelectedId((cur) => (cur === id ? null : cur));
    }
    function onPresence({ users: incoming }) {
      setUsers(incoming);
    }
    function onCursorMove({ id, x, y }) {
      setCursors((prev) => ({ ...prev, [id]: { x, y } }));
    }
    function onCursorLeave({ id }) {
      setCursors((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }

    socket.on("canvas:sync", onSync);
    socket.on("shape:add", onRemoteAdd);
    socket.on("shape:update", onRemoteUpdate);
    socket.on("shape:delete", onRemoteDelete);
    socket.on("presence", onPresence);
    socket.on("cursor:move", onCursorMove);
    socket.on("cursor:leave", onCursorLeave);
    return () => {
      socket.off("canvas:sync", onSync);
      socket.off("shape:add", onRemoteAdd);
      socket.off("shape:update", onRemoteUpdate);
      socket.off("shape:delete", onRemoteDelete);
      socket.off("presence", onPresence);
      socket.off("cursor:move", onCursorMove);
      socket.off("cursor:leave", onCursorLeave);
    };
  }, []);

  // 선택된 도형을 Delete/Backspace 로 삭제
  useEffect(() => {
    function onKey(e) {
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        e.preventDefault();
        deleteShape(selectedId);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  // 새 도형 생성: 로컬 반영 + 서버로 전송
  function createShape(shape) {
    setShapes((prev) => [...prev, shape]);
    socket.emit("shape:add", { shape });
  }

  // 드래그 중 실시간 위치 중계 (로컬 state 는 건드리지 않음 → 드래그 충돌 방지)
  function liveMoveShape(id, x, y) {
    socket.emit("shape:update", { id, x, y });
  }

  // 드래그 종료: 로컬 확정 + 서버로 전송
  function moveShape(id, x, y) {
    setShapes((prev) => prev.map((s) => (s.id === id ? { ...s, x, y } : s)));
    socket.emit("shape:update", { id, x, y });
  }

  // 도형 삭제: 로컬 반영 + 서버로 전송
  function deleteShape(id) {
    setShapes((prev) => prev.filter((s) => s.id !== id));
    setSelectedId((cur) => (cur === id ? null : cur));
    socket.emit("shape:delete", { id });
  }

  // 내 커서 위치 전송 (약 25fps 로 스로틀)
  function reportCursor(x, y) {
    const now = Date.now();
    if (now - lastCursorSent.current < 40) return;
    lastCursorSent.current = now;
    socket.emit("cursor:move", { x, y });
  }

  return (
    <div className="app">
      <Toolbar
        tool={tool}
        setTool={setTool}
        color={color}
        setColor={setColor}
        connected={connected}
        room={room}
        users={users}
        myId={myId}
      />
      {!connected && (
        <div className="reconnect-banner">
          연결이 끊겼습니다 — 자동으로 재연결 중…
        </div>
      )}
      <Canvas
        tool={tool}
        color={color}
        shapes={shapes}
        onCreateShape={createShape}
        onLiveMoveShape={liveMoveShape}
        onMoveShape={moveShape}
        selectedId={selectedId}
        setSelectedId={setSelectedId}
        onCursorMove={reportCursor}
        cursors={cursors}
        users={users}
        myId={myId}
      />
    </div>
  );
}
