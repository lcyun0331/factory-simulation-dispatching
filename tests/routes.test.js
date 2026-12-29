import test from "node:test";
import assert from "node:assert/strict";
import { createSample } from "../src/sample.js";
import { CELL, TILE, planRoutes } from "../src/ui/routes.js";

// 길이 겹쳐서 알아보기 어려웠던 배치
const crowded = () => {
  const factory = createSample();
  const places = { 절단: [0, 0], 용접: [0, 2], 밀링: [9, 0], 선반: [5, 4], 검사: [12, 6] };
  for (const machine of factory.machines) [machine.col, machine.row] = places[machine.name];
  return factory;
};
const middle = (value) => value * CELL + CELL / 2;
const overlap = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

for (const [name, create] of Object.entries({ 예제: createSample, "겹치던 배치": crowded })) {
  for (const selected of [null, 0, 1, 2]) {
    test(`${name}, ${selected === null ? "전체" : `작업 ${selected + 1}`}: 이름표가 기계나 다른 이름표에 가려지지 않는다`, () => {
      const factory = create();
      const { labels } = planRoutes(factory, selected === null ? null : factory.types[selected].id);
      const tiles = factory.machines.map(({ col, row }) => ({
        left: middle(col) - TILE,
        right: middle(col) + TILE,
        top: middle(row) - TILE,
        bottom: middle(row) + TILE,
      }));
      labels.forEach(({ box, text }, index) => {
        for (const other of [...tiles, ...labels.slice(0, index).map((item) => item.box)]) {
          assert.ok(!overlap(box, other), text);
        }
      });
    });
  }

  test(`${name}: 다른 작업의 길은 같은 선 위에 겹치지 않는다`, () => {
    const { lines } = planRoutes(create());
    const owners = new Map();
    for (const { typeId, points } of lines) {
      for (let i = 1; i < points.length; i += 1) {
        const [p, q] = [points[i - 1], points[i]];
        const track = p.y === q.y ? `가로 ${p.y}` : `세로 ${p.x}`;
        const range = p.y === q.y ? [p.x, q.x] : [p.y, q.y];
        const [from, to] = [Math.min(...range), Math.max(...range)];
        for (const other of owners.get(track) ?? []) {
          assert.ok(other.typeId === typeId || to <= other.from || from >= other.to, track);
        }
        owners.set(track, [...(owners.get(track) ?? []), { typeId, from, to }]);
      }
    }
  });
}

test("작업 하나를 고르면 그 작업의 이동만 순서 번호와 함께 나온다", () => {
  const factory = crowded();
  const { lines, labels } = planRoutes(factory, factory.types[0].id); // 절단 → 선반 → 밀링 → 검사
  assert.equal(lines.length, 3);
  assert.deepEqual(labels.map((item) => item.text), ["① 9칸 · 1분 30초", "② 8칸 · 1분 20초", "③ 9칸 · 1분 30초"]);
  assert.deepEqual(new Set(lines.map((line) => line.color)).size, 1);
});

test("화살표는 도착하는 기계의 테두리에 닿는다", () => {
  const factory = crowded();
  const { lines } = planRoutes(factory, factory.types[0].id);
  ["선반", "밀링", "검사"].forEach((name, index) => {
    const machine = factory.machines.find((item) => item.name === name);
    const { arrow } = lines[index];
    const reach = Math.max(Math.abs(arrow.x - middle(machine.col)), Math.abs(arrow.y - middle(machine.row)));
    assert.equal(reach, TILE);
  });
});
