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
        setShapes={setShapes}
        selectedId={selectedId}
        setSelectedId={setSelectedId}
      />
    </div>
  );
}
