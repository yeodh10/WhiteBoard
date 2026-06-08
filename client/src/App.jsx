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

    socket.on("shape:add", onRemoteAdd);
    return () => {
      socket.off("shape:add", onRemoteAdd);
    };
  }, []);

  // 새 도형 생성: 로컬 반영 + 서버로 전송
  function createShape(shape) {
    setShapes((prev) => [...prev, shape]);
    socket.emit("shape:add", { shape });
  }

  // 도형 이동: 일단 로컬만 (동기화는 Phase 3)
  function moveShape(id, x, y) {
    setShapes((prev) =>
      prev.map((s) => (s.id === id ? { ...s, x, y } : s)),
    );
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
        onMoveShape={moveShape}
        selectedId={selectedId}
        setSelectedId={setSelectedId}
      />
    </div>
  );
}
