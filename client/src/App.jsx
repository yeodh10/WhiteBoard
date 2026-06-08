import { useEffect, useState } from "react";
import { socket } from "./socket";
import "./App.css";

function App() {
  const [connected, setConnected] = useState(socket.connected);
  const [socketId, setSocketId] = useState(socket.id ?? null);

  useEffect(() => {
    function onConnect() {
      console.log("connected", socket.id);
      setConnected(true);
      setSocketId(socket.id);
    }

    function onDisconnect(reason) {
      console.log("disconnected", reason);
      setConnected(false);
      setSocketId(null);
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

  return (
    <div className="phase0">
      <h1>실시간 협업 화이트보드</h1>
      <p className="status">
        서버 연결:{" "}
        <span className={connected ? "dot on" : "dot off"} />
        {connected ? `connected (${socketId})` : "disconnected"}
      </p>
      <p className="hint">Phase 0 — 소켓 연결 확인. 콘솔에 "connected" 로그가 찍힙니다.</p>
    </div>
  );
}

export default App;
