// 격자 배경의 배치도
import { travelTime, cellsBetween } from "../factory.js";
import { $, formatTime, h, s, utilizationColor } from "./dom.js";
import { CELL, COLS, ROWS, legsOf, planRoutes, typeColor } from "./routes.js";

// 화살표 머리. 끝점(x, y)에서 dx, dy 방향을 가리킨다.
function arrowHead({ x, y, dx, dy }, color) {
  const [length, half] = [11, 6];
  const back = { x: x - dx * length, y: y - dy * length };
  const points = [
    [x, y],
    [back.x - dy * half, back.y + dx * half],
    [back.x + dy * half, back.y - dx * half],
  ];
  return s("polygon", { class: "arrow", points: points.map((point) => point.join(",")).join(" "), fill: color });
}

export function drawLayout(factory, insights, { selectedId, onMove }) {
  const width = COLS * CELL;
  const height = ROWS * CELL;
  const svg = s("svg", { viewBox: `0 0 ${width} ${height}`, role: "group", "aria-label": "공장 배치도" });

  for (let col = 0; col <= COLS; col += 1) {
    svg.append(s("line", { class: "grid", x1: col * CELL, x2: col * CELL, y1: 0, y2: height }));
  }
  for (let row = 0; row <= ROWS; row += 1) {
    svg.append(s("line", { class: "grid", x1: 0, x2: width, y1: row * CELL, y2: row * CELL }));
  }

  const { lines, labels } = planRoutes(factory, selectedId);
  for (const line of lines) {
    svg.append(
      s(
        "polyline",
        {
          class: "route",
          points: line.points.map(({ x, y }) => `${x},${y}`).join(" "),
          stroke: line.color,
          "stroke-width": line.width,
        },
        s("title", {}, line.title),
      ),
    );
  }
  const visited = factory.types.find((type) => type.id === selectedId)?.steps.map((step) => step.machineId);
  for (const machine of factory.machines) {
    const node = drawMachine(svg, factory, machine, insights, onMove);
    if (visited && !visited.includes(machine.id)) node.classList.add("unused");
    svg.append(node);
  }
  // 화살표와 이름표는 기계에 가려지지 않게 맨 위에 그린다.
  svg.append(...lines.map((line) => arrowHead(line.arrow, line.color)));
  for (const { x, y, width: labelWidth, text } of labels) {
    svg.append(
      s("rect", { class: "route-label", x: x - labelWidth / 2, y: y - 10, width: labelWidth, height: 20, rx: 4 }),
      s("text", { class: "route-text", x, y: y + 4, "text-anchor": "middle" }, text),
    );
  }
  $("layout").replaceChildren(svg);
}

// 배치도 위의 작업별 보기 버튼. 색 안내도 겸한다.
export function drawRouteFilter(factory, selectedId, onSelect) {
  const button = (id, label, color) => {
    const swatch = color ? h("i") : null;
    if (swatch) swatch.style.background = color;
    return h(
      "button",
      {
        type: "button",
        "aria-pressed": String(selectedId === id),
        onclick: () => {
          onSelect(id);
          document.querySelector('#route-filter [aria-pressed="true"]')?.focus();
        },
      },
      swatch,
      label,
    );
  };

  const type = factory.types.find((item) => item.id === selectedId);
  let summary = "선 색은 작업 종류예요. 작업을 누르면 그 경로만 순서대로 보여요.";
  if (type) {
    const names = type.steps.map((step) => factory.machines.find((item) => item.id === step.machineId)?.name ?? "?");
    const total = legsOf(factory, type).reduce((sum, { a, b }) => sum + travelTime(factory, cellsBetween(a, b)), 0);
    summary = names.length > 0 ? names.join(" → ") : "라우팅이 아직 없어요";
    if (names.length > 0 && Number.isFinite(total)) summary += ` · 이동 시간 ${formatTime(total)}`;
  }
  $("route-filter").replaceChildren(
    button(null, "전체", null),
    ...factory.types.map((item, index) => button(item.id, item.name || "이름 없음", typeColor(index))),
  );
  $("route-summary").textContent = summary;
}

function drawMachine(svg, factory, machine, insights, onMove) {
  const result = insights?.machines.find((item) => item.id === machine.id);
  const color = result ? utilizationColor(result.utilization) : { fill: "#ffffff", ink: "#191919" };
  const place = (x, y) => `translate(${x} ${y})`;
  const home = [machine.col * CELL, machine.row * CELL];
  const name = machine.name.length > 4 ? `${machine.name.slice(0, 3)}…` : machine.name;

  const group = s(
    "g",
    {
      class: "machine",
      tabindex: 0,
      "data-machine": machine.id,
      transform: place(...home),
      "aria-label": `${machine.name}, 가로 ${machine.col + 1}칸, 세로 ${machine.row + 1}칸${result ? `, 규칙 ${result.rule}, 가동률 ${Math.round(result.utilization * 100)}%` : ""}. 화살표 키로 옮길 수 있음`,
    },
    s("title", {}, machine.name),
    s("rect", { x: 3, y: 3, width: CELL - 6, height: CELL - 6, rx: 6, fill: color.fill }),
    s("text", { x: CELL / 2, y: result ? 25 : 33, "text-anchor": "middle", fill: color.ink }, name),
    result ? s("text", { class: "rule", x: CELL / 2, y: 42, "text-anchor": "middle", fill: color.ink }, result.rule) : null,
  );

  const moveTo = (col, row) => {
    const target = {
      col: Math.max(0, Math.min(COLS - 1, col)),
      row: Math.max(0, Math.min(ROWS - 1, row)),
    };
    const occupied = factory.machines.some(
      (item) => item !== machine && item.col === target.col && item.row === target.row,
    );
    const same = target.col === machine.col && target.row === machine.row;
    if (occupied || same) group.setAttribute("transform", place(...home));
    else onMove(machine, target);
  };

  let grab = null;
  const toLayout = (event) => new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  group.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const point = toLayout(event);
    grab = { x: point.x - home[0], y: point.y - home[1], at: home };
    group.setPointerCapture(event.pointerId);
    group.classList.add("dragging");
  });
  group.addEventListener("pointermove", (event) => {
    if (!grab) return;
    const point = toLayout(event);
    grab.at = [point.x - grab.x, point.y - grab.y];
    group.setAttribute("transform", place(...grab.at));
  });
  group.addEventListener("pointerup", () => {
    if (!grab) return;
    const [x, y] = grab.at;
    grab = null;
    group.classList.remove("dragging");
    moveTo(Math.round(x / CELL), Math.round(y / CELL));
  });
  group.addEventListener("pointercancel", () => {
    grab = null;
    group.classList.remove("dragging");
    group.setAttribute("transform", place(...home));
  });
  group.addEventListener("keydown", (event) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!step) return;
    event.preventDefault();
    moveTo(machine.col + step[0], machine.row + step[1]);
    document.querySelector(`.machine[data-machine="${machine.id}"]`)?.focus();
  });
  return group;
}

export function highlightMachine(id) {
  for (const node of document.querySelectorAll(".machine")) {
    node.classList.toggle("highlight", node.dataset.machine === String(id));
  }
}
