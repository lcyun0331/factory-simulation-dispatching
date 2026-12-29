// 격자 배경의 배치도
import { cellsBetween, travelTime } from "../factory.js";
import { $, formatTime, s, utilizationColor } from "./dom.js";

export const COLS = 16;
export const ROWS = 10;
const CELL = 56;
const center = (value) => value * CELL + CELL / 2;

// 제품이 오가는 기계 쌍과 횟수. 방향은 합친다.
function findRoutes(factory) {
  const routes = new Map();
  for (const order of factory.orders) {
    const steps = factory.types.find((item) => item.id === order.typeId)?.steps ?? [];
    const trips = order.quantity > 0 ? order.quantity : 0;
    for (let i = 1; i < steps.length; i += 1) {
      const pair = [steps[i - 1].machineId, steps[i].machineId].sort((a, b) => a - b);
      if (pair[0] === pair[1] || trips === 0) continue;
      const key = pair.join("-");
      const route = routes.get(key) ?? { pair, trips: 0 };
      route.trips += trips;
      routes.set(key, route);
    }
  }
  const byId = new Map(factory.machines.map((item) => [item.id, item]));
  return [...routes.values()]
    .map(({ pair, trips }) => ({ a: byId.get(pair[0]), b: byId.get(pair[1]), trips }))
    .filter(({ a, b }) => a && b);
}

// 꺾이는 길을 한 칸씩 나눈다. 가운데 좌표를 이름으로 써서 같은 칸을 지나는 길을 알아낸다.
function splitPath(path) {
  const parts = [];
  for (const i of [0, 1]) {
    const [from, to] = [path[i], path[i + 1]];
    const length = cellsBetween(from, to);
    for (let k = 0; k < length; k += 1) {
      const ratio = (k + 0.5) / length;
      const col = from.col + (to.col - from.col) * ratio;
      const row = from.row + (to.row - from.row) * ratio;
      parts.push({ col, row, key: `${col.toFixed(1)},${row.toFixed(1)}` });
    }
  }
  return parts;
}

// 두 가지 길 중에서 다른 기계를 덜 지나고, 이미 그린 길과 덜 겹치는 쪽을 고른다.
function choosePath(a, b, machines, usage) {
  const options = [
    [a, { col: b.col, row: a.row }, b],
    [a, { col: a.col, row: b.row }, b],
  ];
  const between = (value, x, y) => value >= Math.min(x, y) && value <= Math.max(x, y);
  const cost = (path) => {
    const blocked = machines.filter(
      (item) =>
        item !== a &&
        item !== b &&
        [0, 1].some(
          (i) =>
            between(item.col, path[i].col, path[i + 1].col) && between(item.row, path[i].row, path[i + 1].row),
        ),
    ).length;
    return blocked * 100 + splitPath(path).filter((part) => usage.has(part.key)).length;
  };
  return cost(options[1]) < cost(options[0]) ? options[1] : options[0];
}

// 이름표 자리를 찾는다. 다른 이름표나 기계와 겹치지 않고, 이 길만 지나는 칸이 좋다.
function placeLabel(path, text, taken, usage) {
  const width = text.length * 8 + 10;
  const parts = splitPath(path);
  const cost = (part, index) => {
    const box = boxOf(part);
    const hits = taken.filter(
      (other) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top,
    ).length;
    return hits * 1000 + (usage.get(part.key) - 1) * 100 + Math.abs(index - (parts.length - 1) / 2);
  };
  const boxOf = ({ col, row }) => ({
    left: center(col) - width / 2,
    right: center(col) + width / 2,
    top: center(row) - 10,
    bottom: center(row) + 10,
  });
  const costs = parts.map(cost);
  const spot = parts[costs.indexOf(Math.min(...costs))];
  taken.push(boxOf(spot));
  return { x: center(spot.col), y: center(spot.row), width };
}

export function drawLayout(factory, insights, onMove) {
  const width = COLS * CELL;
  const height = ROWS * CELL;
  const svg = s("svg", { viewBox: `0 0 ${width} ${height}`, role: "group", "aria-label": "공장 배치도" });

  for (let col = 0; col <= COLS; col += 1) {
    svg.append(s("line", { class: "grid", x1: col * CELL, x2: col * CELL, y1: 0, y2: height }));
  }
  for (let row = 0; row <= ROWS; row += 1) {
    svg.append(s("line", { class: "grid", x1: 0, x2: width, y1: row * CELL, y2: row * CELL }));
  }

  const routes = findRoutes(factory).sort((a, b) => b.trips - a.trips);
  const maxTrips = Math.max(1, ...routes.map((item) => item.trips));
  const canTravel = factory.speed > 0 && factory.cellMeters >= 0;
  const taken = factory.machines.map((item) => ({
    left: item.col * CELL,
    right: (item.col + 1) * CELL,
    top: item.row * CELL,
    bottom: (item.row + 1) * CELL,
  }));
  const labels = [];
  const usage = new Map(); // 칸마다 지나는 길의 수
  for (const route of routes) {
    route.path = choosePath(route.a, route.b, factory.machines, usage);
    for (const { key } of splitPath(route.path)) usage.set(key, (usage.get(key) ?? 0) + 1);
  }
  for (const { a, b, trips, path } of routes) {
    if (cellsBetween(a, b) === 0) continue;
    svg.append(
      s(
        "polyline",
        {
          class: "route",
          points: path.map((point) => `${center(point.col)},${center(point.row)}`).join(" "),
          "stroke-width": 2 + (trips / maxTrips) * 7,
        },
        s("title", {}, `${a.name} ↔ ${b.name}: ${trips}번 이동`),
      ),
    );
    const cells = cellsBetween(a, b);
    const text = canTravel ? `${cells}칸 · ${formatTime(travelTime(factory, cells))}` : `${cells}칸`;
    const { x, y, width: labelWidth } = placeLabel(path, text, taken, usage);
    labels.push(
      s("rect", { class: "route-label", x: x - labelWidth / 2, y: y - 10, width: labelWidth, height: 20, rx: 4 }),
      s("text", { class: "route-text", x, y: y + 4, "text-anchor": "middle" }, text),
    );
  }
  svg.append(...labels);

  for (const machine of factory.machines) svg.append(drawMachine(svg, factory, machine, insights, onMove));
  $("layout").replaceChildren(svg);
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
