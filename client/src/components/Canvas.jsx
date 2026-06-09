import { useEffect, useRef, useState } from "react";
import { Stage, Layer, Rect, Ellipse, Group, Circle, Text } from "react-konva";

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
  onCreateShape,
  onLiveMoveShape,
  onMoveShape,
  selectedId,
  setSelectedId,
  onCursorMove,
  cursors = {},
  users = [],
  myId,
}) {
  const colorById = Object.fromEntries(users.map((u) => [u.id, u.color]));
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
    const pos = e.target.getStage().getPointerPosition();
    if (!pos) return;
    // 항상 내 커서 위치를 알린다(스로틀은 상위에서)
    onCursorMove?.(pos.x, pos.y);
    if (drawing.current) {
      setDraft((d) => (d ? { ...d, width: pos.x - d.x, height: pos.y - d.y } : d));
    }
  }

  function handleMouseUp() {
    if (!drawing.current) return;
    drawing.current = false;
    setDraft((current) => {
      if (current) {
        const norm = normalize(current);
        // 클릭만 한 경우(너무 작은 도형)는 무시
        if (norm.width >= 3 || norm.height >= 3) {
          onCreateShape(norm);
          setSelectedId(norm.id);
        }
      }
      return null;
    });
  }

  // Konva node 의 위치를 도형의 좌상단(x,y) 기준으로 환산한다.
  // (Ellipse 는 node 위치가 중심점이므로 보정)
  function nodeTopLeft(node, shape) {
    if (shape.kind === "rect") {
      return { x: node.x(), y: node.y() };
    }
    return { x: node.x() - shape.width / 2, y: node.y() - shape.height / 2 };
  }

  function handleDragMove(e, shape) {
    const { x, y } = nodeTopLeft(e.target, shape);
    onLiveMoveShape(shape.id, x, y);
  }

  function handleDragEnd(e, shape) {
    const { x, y } = nodeTopLeft(e.target, shape);
    onMoveShape(shape.id, x, y);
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
      onDragMove: (e) => handleDragMove(e, shape),
      onDragEnd: (e) => handleDragEnd(e, shape),
      stroke: isSelected ? "#ffffff" : undefined,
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

      {/* 다른 사람들의 커서 */}
      <Layer listening={false}>
        {Object.entries(cursors).map(([id, pos]) => {
          if (id === myId) return null;
          const c = colorById[id] || "#888888";
          return (
            <Group key={id} x={pos.x} y={pos.y}>
              <Circle radius={6} fill={c} stroke="#1e1e1e" strokeWidth={1.5} />
              <Text
                text={id.slice(0, 4)}
                x={10}
                y={-4}
                fontSize={11}
                fill={c}
              />
            </Group>
          );
        })}
      </Layer>
    </Stage>
  );
}
