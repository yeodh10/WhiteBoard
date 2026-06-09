const TOOLS = [
  { id: "select", label: "선택" },
  { id: "rect", label: "사각형" },
  { id: "circle", label: "원" },
];

export default function Toolbar({
  tool,
  setTool,
  color,
  setColor,
  connected,
  room,
}) {
  return (
    <div className="toolbar">
      <div className="tools">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={tool === t.id ? "tool active" : "tool"}
            onClick={() => setTool(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <label className="color-pick">
        색상
        <input
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
        />
      </label>

      <span className="spacer" />

      {room && <span className="room">방: {room}</span>}

      <span className={connected ? "conn on" : "conn off"}>
        <span className="dot" />
        {connected ? "connected" : "disconnected"}
      </span>
    </div>
  );
}
