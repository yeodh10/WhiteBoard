import { useEffect, useRef, useState } from "react";
import { Stage, Layer, Rect, Ellipse } from "react-konva";

const TOOLBAR_HEIGHT = 52;

// 그리는 방향(왼쪽위→오른쪽아래가 아닐 때)에 따라 음수가 된 width/height를
// 양수로 바꾸고 x,y를 좌상단 기준으로 정규화한다.
function normalize(s) {
  let { x, y, width, height } = s;
  if (width < 0) {
    x += width;
    width = -width;
  }
  if (height < 0) {
    y += height;
    height = -height;
  }
  return { ...s, x, y, width, height };
}

function useWindowSize() {
  const [size, setSize] = useState({
    w: window.innerWidth,
    h: window.innerHeight,
  });
  useEffect(() => {
    const onResize = () =>
      setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return size;
}

export default function Canvas({
  tool,
  color,
  shapes,
  setShapes,
  selectedId,
  setSelectedId,
}) {
  const [draft, setDraft] = useState(null);
  const drawing = useRef(false);
  const { w, h } = useWindowSize();

  function handleMouseDown(e) {
    const stage = e.target.getStage();
    const clickedEmpty = e.target === stage;

    if (tool === "select") {
      if (clickedEmpty) setSelectedId(null);
      return;
    }

    // 그리기 시작
    const pos = stage.getPointerPosition();
    drawing.current = true;
    setDraft({
      id: crypto.randomUUID(),
      kind: tool,
      x: pos.x,
      y: pos.y,
      width: 0,
      height: 0,
      color,
    });
  }

  function handleMouseMove(e) {
    if (!drawing.current) return;
    const pos = e.target.getStage().getPointerPosition();
    setDraft((d) => (d ? { ...d, width: pos.x - d.x, height: pos.y - d.y } : d));
  }

  function handleMouseUp() {
    if (!drawing.current) return;
    drawing.current = false;
    setDraft((current) => {
      if (current) {
        const norm = normalize(current);
        // 클릭만 한 경우(너무 작은 도형)는 무시
        if (norm.width >= 3 || norm.height >= 3) {
          setShapes((prev) => [...prev, norm]);
          setSelectedId(norm.id);
        }
      }
      return null;
    });
  }

  function handleDragEnd(e, shape) {
    const node = e.target;
    let x;
    let y;
    if (shape.kind === "rect") {
      x = node.x();
      y = node.y();
    } else {
      // Ellipse 의 node 위치는 중심점이므로 좌상단으로 환산
      x = node.x() - shape.width / 2;
      y = node.y() - shape.height / 2;
    }
    setShapes((prev) =>
      prev.map((s) => (s.id === shape.id ? { ...s, x, y } : s)),
    );
  }

  function renderShape(shape, isDraft = false) {
    const isSelected = !isDraft && shape.id === selectedId;
    const common = {
      key: shape.id,
      fill: shape.color,
      draggable: !isDraft && tool === "select",
      onMouseDown: (e) => {
        if (tool === "select") {
          // 도형 클릭이 스테이지의 빈영역 클릭으로 전파되지 않도록
          e.cancelBubble = true;
          setSelectedId(shape.id);
        }
      },
      onDragEnd: (e) => handleDragEnd(e, shape),
      stroke: isSelected ? "#111827" : undefined,
      strokeWidth: isSelected ? 2 : 0,
    };

    if (shape.kind === "rect") {
      return (
        <Rect
          {...common}
          x={shape.x}
          y={shape.y}
          width={shape.width}
          height={shape.height}
        />
      );
    }
    return (
      <Ellipse
        {...common}
        x={shape.x + shape.width / 2}
        y={shape.y + shape.height / 2}
        radiusX={shape.width / 2}
        radiusY={shape.height / 2}
      />
    );
  }

  return (
    <Stage
      width={w}
      height={h - TOOLBAR_HEIGHT}
      className="stage"
      style={{ cursor: tool === "select" ? "default" : "crosshair" }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      <Layer>
        {shapes.map((s) => renderShape(s))}
        {draft && renderShape(normalize(draft), true)}
      </Layer>
    </Stage>
  );
}
