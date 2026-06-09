import { useEffect, useState } from "react";
import { socket } from "./socket";
import Toolbar from "./components/Toolbar";
import Canvas from "./components/Canvas";
import "./App.css";

export default function App() {
  const [connected, setConnected] = useState(socket.connected);
  const [tool, setTool] = useState("select"); // select | rect | circle
  const [color, setColor] = useState("#378ADD");
  const [shapes, setShapes] = useState([]);
  const [selectedId, setSelectedId] = useState(null);

  // 연결 상태
  useEffect(() => {
    function onConnect() {
      console.log("connected", socket.id);
      setConnected(true);
    }
    function onDisconnect(reason) {
      console.log("disconnected", reason);
      setConnected(false);
    }

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.connect();

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.disconnect();
    };
  }, []);

  // 원격에서 들어오는 도형 이벤트 수신
  useEffect(() => {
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

    socket.on("shape:add", onRemoteAdd);
    socket.on("shape:update", onRemoteUpdate);
    socket.on("shape:delete", onRemoteDelete);
    return () => {
      socket.off("shape:add", onRemoteAdd);
      socket.off("shape:update", onRemoteUpdate);
      socket.off("shape:delete", onRemoteDelete);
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

  return (
    <div className="app">
      <Toolbar
        tool={tool}
        setTool={setTool}
        color={color}
        setColor={setColor}
        connected={connected}
      />
      <Canvas
        tool={tool}
        color={color}
        shapes={shapes}
        onCreateShape={createShape}
        onLiveMoveShape={liveMoveShape}
        onMoveShape={moveShape}
        selectedId={selectedId}
        setSelectedId={setSelectedId}
      />
    </div>
  );
}
