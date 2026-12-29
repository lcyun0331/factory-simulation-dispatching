import test from "node:test";
import assert from "node:assert/strict";
import { MINUTE, buildProblem, checkFactory } from "../src/factory.js";
import { GOALS, createInsights } from "../src/insights.js";
import { findBestRules } from "../src/optimizer.js";
import { createSample } from "../src/sample.js";
import { RULES, measure, simulate } from "../src/simulator.js";

const twoMachines = (dueA, dueB) => ({
  cellMeters: 10,
  speed: 60,
  machines: [{ id: 1, name: "M1", col: 0, row: 0 }, { id: 2, name: "M2", col: 3, row: 0 }],
  types: [
    { id: 3, name: "A", steps: [{ machineId: 1, minutes: 3 }, { machineId: 2, minutes: 2 }] },
    { id: 4, name: "B", steps: [{ machineId: 1, minutes: 1 }, { machineId: 2, minutes: 4 }] },
  ],
  orders: [{ id: 5, typeId: 3, quantity: 1, due: dueA }, { id: 6, typeId: 4, quantity: 1, due: dueB }],
});

test("손으로 푼 예제: M1만 SPT로 바꾸면 9.5분이 7.5분이 된다", () => {
  const result = createInsights(twoMachines(9, 5), "makespan");
  assert.equal(result.status, "improved");
  assert.equal(result.before, 9.5 * MINUTE);
  assert.equal(result.after, 7.5 * MINUTE);
  assert.deepEqual(result.machines.map((item) => item.rule), ["SPT", "FIFO"]);
  assert.ok(Math.abs(result.machines[0].effect - 2 / 9.5) < 1e-9);
  assert.equal(result.bottleneckId, 2); // M2는 6분, M1은 4분 일한다
  assert.equal(result.exhaustive, true);
  assert.equal(result.evaluated, 16); // 규칙 4개, 기계 2대
});

test("고르지 않은 목표의 변화도 알려준다", () => {
  const { others } = createInsights(twoMachines(9, 5), "makespan");
  assert.deepEqual(others, [
    { goal: "totalTardiness", before: 4.5 * MINUTE, after: 0.5 * MINUTE },
    { goal: "averageWait", before: 2 * MINUTE, after: 1 * MINUTE },
  ]);
});

test("기준값이 0이면 개선할 것이 없다고 하고 FIFO를 유지한다", () => {
  const result = createInsights(twoMachines(100, 100), "totalTardiness");
  assert.equal(result.status, "nothing-to-improve");
  assert.ok(result.machines.every((item) => item.rule === "FIFO" && item.effect === null));
});

test("차이가 작으면 추천하지 않는다", () => {
  const factory = twoMachines(9, 5);
  factory.orders = [factory.orders[0]]; // 제품이 하나면 규칙이 상관없다
  const result = createInsights(factory, "makespan");
  assert.equal(result.status, "similar");
  assert.ok(result.machines.every((item) => item.rule === "FIFO"));
  assert.equal(result.after, result.before);
});

test("추천 조합을 다시 시뮬레이션한 값이 인사이트 숫자와 같다", () => {
  const factory = createSample();
  assert.deepEqual(checkFactory(factory), []);
  const problem = buildProblem(factory);
  for (const goal of Object.keys(GOALS)) {
    const result = createInsights(factory, goal);
    const rules = result.machines.map((item) => item.rule);
    assert.equal(measure(problem, simulate(problem, rules))[goal], result.after, goal);
    assert.ok(result.after <= result.before, goal);
  }
});

test("빠른 탐색은 한 규칙으로 통일한 것보다 나쁘지 않고, 전부 계산한 값보다 좋을 수 없다", () => {
  const problem = buildProblem(createSample());
  const valueOf = (rules, goal) => measure(problem, simulate(problem, rules))[goal];
  for (const goal of Object.keys(GOALS)) {
    const all = findBestRules(problem, goal);
    const quick = findBestRules(problem, goal, 0);
    assert.equal(all.exhaustive, true);
    assert.equal(all.evaluated, 4 ** 5);
    assert.equal(quick.exhaustive, false);
    const quickValue = valueOf(quick.rules, goal);
    assert.ok(quickValue >= valueOf(all.rules, goal), goal);
    for (const rule of Object.keys(RULES)) {
      assert.ok(quickValue <= valueOf(Array(5).fill(rule), goal), `${goal} ${rule}`);
    }
  }
});

test("검사를 통과하지 못한 스케줄은 인사이트로 나가지 않는다", () => {
  const broken = (...input) => simulate(...input).slice(1);
  assert.throws(() => createInsights(twoMachines(9, 5), "makespan", broken), /검사를 통과하지 못해/);
});
