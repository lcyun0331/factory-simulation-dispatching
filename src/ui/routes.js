// 배치도에 그릴 작업 경로를 정한다: 어디로 꺾고, 얼마나 떨어뜨리고, 이름표를 어디에 둘지.
// 그리는 일은 layout.js가 한다.
import { cellsBetween, travelTime } from "../factory.js";
import { formatTime } from "./dom.js";

export const COLS = 16;
export const ROWS = 10;
export const CELL = 56;
export const TILE = 25; // 기계 네모의 절반 크기

// 색은 작업 종류의 순서대로 쓴다. 색이 모자라면 회색으로 그리고 "작업별 보기"로 구분한다.
const COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
export const typeColor = (index) => COLORS[index] ?? "#7a828c";

const center = (value) => value * CELL + CELL / 2;
const sameSpot = (p, q) => p.col === q.col && p.row === q.row;

// 라우팅을 "어느 기계에서 어느 기계로"의 목록으로 바꾼다. 같은 기계에서 이어 하는 공정은 이동이 없다.
export function legsOf(factory, type) {
  const machines = type.steps.map((step) => factory.machines.find((item) => item.id === step.machineId));
  const legs = [];
  for (let i = 1; i < machines.length; i += 1) {
    const [a, b] = [machines[i - 1], machines[i]];
    if (a && b && !sameSpot(a, b)) legs.push({ a, b, number: legs.length + 1 });
  }
  return legs;
}

// 거리가 같은(가로 + 세로) 길을 모두 만든다. 한 번 또는 두 번 꺾인다.
function possiblePaths(a, b) {
  const range = (x, y) => Array.from({ length: Math.abs(x - y) + 1 }, (_, i) => Math.min(x, y) + i);
  const paths = [
    ...range(a.col, b.col).map((col) => [a, { col, row: a.row }, { col, row: b.row }, b]),
    ...range(a.row, b.row).map((row) => [a, { col: a.col, row }, { col: b.col, row }, b]),
  ];
  return paths.map((path) => {
    const spots = path.map(({ col, row }) => ({ col, row })).filter((p, i, all) => i === 0 || !sameSpot(p, all[i - 1]));
    // 곧게 이어지는 가운데 점은 뺀다.
    return spots.filter((p, i) => {
      const [before, after] = [spots[i - 1], spots[i + 1]];
      if (!before || !after) return true;
      return !((before.col === p.col && p.col === after.col) || (before.row === p.row && p.row === after.row));
    });
  });
}

// 길 위의 점을 1/4칸마다 뽑는다. 길이 겹치는지 볼 때 쓴다.
function samplesOf(path) {
  const samples = [];
  for (let i = 1; i < path.length; i += 1) {
    const [from, to] = [path[i - 1], path[i]];
    const count = cellsBetween(from, to) * 4;
    for (let k = i === 1 ? 0 : 1; k <= count; k += 1) {
      const col = from.col + ((to.col - from.col) * k) / count;
      const row = from.row + ((to.row - from.row) * k) / count;
      samples.push({ col, row, horizontal: from.row === to.row, key: `${col.toFixed(2)},${row.toFixed(2)}` });
    }
  }
  return samples;
}

const pairKey = ({ a, b }) => [a.id, b.id].sort((x, y) => x - y).join("-");

// 기계 쌍마다 길을 하나씩 정한다. 다른 기계를 지나지 않고, 다른 길과 덜 겹치고, 덜 꺾이는 길이 좋다.
function planPaths(factory, legs) {
  const pairs = new Map(legs.map((leg) => [pairKey(leg), leg]));
  const options = [...pairs].map(([key, { a, b }]) => ({ key, a, b, paths: possiblePaths(a, b) }));
  options.sort((x, y) => x.paths.length - y.paths.length); // 고를 수 있는 길이 적은 것부터

  const used = new Set();
  const plans = new Map();
  for (const { key, a, b, paths } of options) {
    const others = new Set(
      factory.machines.filter((item) => item !== a && item !== b).map((m) => `${m.col.toFixed(2)},${m.row.toFixed(2)}`),
    );
    let best = null;
    for (const path of paths) {
      const samples = samplesOf(path);
      const cost =
        samples.filter((item) => others.has(item.key)).length * 1000 +
        samples.filter((item) => used.has(item.key)).length * 2 +
        path.length * 3;
      if (best === null || cost < best.cost) best = { path, samples, cost };
    }
    for (const { key: spot } of best.samples) used.add(spot);
    plans.set(key, { from: a, ...best });
  }
  return plans;
}

// 이름표 자리를 찾는다. 기계, 화살표, 다른 이름표를 가리지 않고 자기 길 가까이에 둔다.
// shifts: 이 이름표가 설명하는 선들이 옆으로 떨어진 거리
function placeLabel(text, samples, shifts, taken, foreign) {
  const [low, high] = [Math.min(...shifts), Math.max(...shifts)];
  const shift = (low + high) / 2;
  const reach = (high - low) / 2;
  const width = [...text].reduce((sum, letter) => sum + (letter.charCodeAt(0) > 255 ? 12 : 7), 12);
  let best = null;
  samples.forEach((sample, index) => {
    const away = sample.horizontal ? reach + 13 : reach + width / 2 + 4;
    for (const side of [0, -1, 1]) {
      const x = center(sample.col) + shift + (sample.horizontal ? 0 : side * away);
      const y = center(sample.row) + shift + (sample.horizontal ? side * away : 0);
      const box = { left: x - width / 2, right: x + width / 2, top: y - 10, bottom: y + 10 };
      const outside = box.left < 2 || box.top < 2 || box.right > COLS * CELL - 2 || box.bottom > ROWS * CELL - 2;
      const hits = taken.filter(
        (item) => box.left < item.right && box.right > item.left && box.top < item.bottom && box.bottom > item.top,
      ).length;
      const covers = foreign.filter(
        (p) => p.x > box.left - 4 && p.x < box.right + 4 && p.y > box.top - 4 && p.y < box.bottom + 4,
      ).length;
      const cost =
        (outside ? 5000 : 0) + hits * 1000 + covers * 60 + Math.abs(side) * 30 + Math.abs(index - (samples.length - 1) / 2);
      if (best === null || cost < best.cost) best = { x, y, width, text, box, cost };
    }
  });
  taken.push(best.box);
  return best;
}

// selectedId가 null이면 모든 작업을, 아니면 그 작업만 순서 번호와 함께 보여준다.
export function planRoutes(factory, selectedId = null) {
  const shown = factory.types
    .map((type, index) => ({ type, color: typeColor(index), legs: legsOf(factory, type) }))
    .filter(({ type, legs }) => legs.length > 0 && (selectedId === null || type.id === selectedId));
  const quantityOf = (type) =>
    factory.orders
      .filter((order) => order.typeId === type.id && order.quantity > 0)
      .reduce((sum, order) => sum + order.quantity, 0);
  const maxQuantity = Math.max(1, ...factory.types.map(quantityOf));

  const legs = shown.flatMap(({ type, color, legs: list }, lane) =>
    list.map((leg) => ({ ...leg, type, color, lane, quantity: quantityOf(type) })),
  );
  const plans = planPaths(factory, legs);

  // 전체 보기에서는 작업마다, 한 작업만 볼 때는 겹치는 이동마다 옆으로 떨어뜨린다.
  let lanes = shown.length;
  if (selectedId !== null) {
    legs.forEach((leg, index) => {
      const spots = new Set(plans.get(pairKey(leg)).samples.slice(2, -2).map((item) => item.key));
      const busy = new Set(
        legs
          .slice(0, index)
          .filter((other) => plans.get(pairKey(other)).samples.slice(2, -2).some((item) => spots.has(item.key)))
          .map((other) => other.lane),
      );
      leg.lane = 0;
      while (busy.has(leg.lane)) leg.lane += 1;
    });
    lanes = 1 + Math.max(0, ...legs.map((leg) => leg.lane));
  }
  const gap = lanes > 1 ? Math.min(9, 36 / (lanes - 1)) : 9;
  const reach = ((lanes - 1) * gap) / 2;

  const taken = factory.machines.map(({ col, row }) => ({
    left: center(col) - TILE - 2,
    right: center(col) + TILE + 2,
    top: center(row) - TILE - 2,
    bottom: center(row) + TILE + 2,
  }));

  const shiftOf = (leg) => leg.lane * gap - reach;
  const lines = legs.map((leg) => {
    const plan = plans.get(pairKey(leg));
    const path = plan.from === leg.a ? plan.path : [...plan.path].reverse();
    const shift = shiftOf(leg);
    const points = path.map(({ col, row }) => ({ x: center(col) + shift, y: center(row) + shift }));
    // 화살표 끝이 도착하는 기계의 테두리에 닿게 한다.
    const [before, last] = path.slice(-2);
    const dx = Math.sign(last.col - before.col);
    const dy = Math.sign(last.row - before.row);
    const arrow = {
      x: dx === 0 ? center(last.col) + shift : center(last.col) - dx * TILE,
      y: dy === 0 ? center(last.row) + shift : center(last.row) - dy * TILE,
      dx,
      dy,
    };
    points[points.length - 1] = { x: arrow.x - dx * 6, y: arrow.y - dy * 6 };
    taken.push({ left: arrow.x - 9, right: arrow.x + 9, top: arrow.y - 9, bottom: arrow.y + 9 });
    return {
      typeId: leg.type.id,
      color: leg.color,
      points,
      arrow,
      width: Math.max(1.5, Math.min(gap - 3, 2 + (leg.quantity / maxQuantity) * 4)),
      title: `${leg.type.name}: ${leg.a.name} → ${leg.b.name}, ${leg.quantity}번 이동`,
    };
  });

  const canTravel = factory.speed > 0 && factory.cellMeters >= 0;
  const labeled = selectedId === null ? [...new Map(legs.map((leg) => [pairKey(leg), leg])).values()] : legs;
  const labels = labeled.map((leg) => {
    const own = pairKey(leg);
    const foreign = [...plans]
      .filter(([key]) => key !== own)
      .flatMap(([, plan]) => plan.samples.map((item) => ({ x: center(item.col), y: center(item.row) })));
    const cells = cellsBetween(leg.a, leg.b);
    const distance = canTravel ? `${cells}칸 · ${formatTime(travelTime(factory, cells))}` : `${cells}칸`;
    const text = selectedId === null ? distance : `${String.fromCodePoint(0x245f + leg.number)} ${distance}`;
    const described = selectedId === null ? legs.filter((other) => pairKey(other) === own) : [leg];
    return placeLabel(text, plans.get(own).samples, described.map(shiftOf), taken, foreign);
  });

  return { lines, labels };
}
