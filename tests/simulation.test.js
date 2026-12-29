import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MINUTE, buildProblem, checkFactory } from "../src/factory.js";
import { RULES, measure, simulate } from "../src/simulator.js";
import { validateSchedule } from "../src/validator.js";

// 손으로 푼 예제: M1과 M2는 3칸 떨어져 있어 이동에 0.5분 걸린다.
const example = () => ({
  cellMeters: 10,
  speed: 60,
  machines: [{ id: "m1", name: "M1", col: 0, row: 0 }, { id: "m2", name: "M2", col: 2, row: 1 }],
  types: [
    { id: "a", name: "A", steps: [{ machineId: "m1", minutes: 3 }, { machineId: "m2", minutes: 2 }] },
    { id: "b", name: "B", steps: [{ machineId: "m1", minutes: 1 }, { machineId: "m2", minutes: 4 }] },
  ],
  orders: [{ id: 1, typeId: "a", quantity: 1, due: 9 }, { id: 2, typeId: "b", quantity: 1, due: 5 }],
});

const solve = (factory, rules) => {
  const problem = buildProblem(factory);
  const schedule = simulate(problem, rules);
  assert.deepEqual(validateSchedule(factory, schedule), []);
  const times = problem.products.map((_, product) =>
    schedule.filter((item) => item.product === product).map((item) => [item.start / MINUTE, item.end / MINUTE]),
  );
  return { schedule, times, metrics: measure(problem, schedule) };
};

test("손으로 푼 예제: 모두 FIFO", () => {
  const { times, metrics } = solve(example(), ["FIFO", "FIFO"]);
  assert.deepEqual(times, [[[0, 3], [3.5, 5.5]], [[3, 4], [5.5, 9.5]]]);
  assert.equal(metrics.makespan, 9.5 * MINUTE);
  assert.equal(metrics.totalTardiness, 4.5 * MINUTE);
  assert.equal(metrics.averageWait, 2 * MINUTE);
});

test("손으로 푼 예제: 모두 SPT", () => {
  const { times, metrics } = solve(example(), ["SPT", "SPT"]);
  assert.deepEqual(times, [[[1, 4], [5.5, 7.5]], [[0, 1], [1.5, 5.5]]]);
  assert.equal(metrics.makespan, 7.5 * MINUTE);
  assert.equal(metrics.totalTardiness, 0.5 * MINUTE);
  assert.equal(metrics.averageWait, 1 * MINUTE);
});

test("기계마다 다른 규칙을 쓸 수 있다", () => {
  // 두 제품이 M2에 모이게 하고 M1은 FIFO, M2만 바꿔 본다.
  const factory = example();
  factory.types = [
    { id: "a", name: "A", steps: [{ machineId: "m2", minutes: 5 }] },
    { id: "b", name: "B", steps: [{ machineId: "m2", minutes: 1 }] },
  ];
  assert.deepEqual(solve(factory, ["SPT", "FIFO"]).times, [[[0, 5]], [[5, 6]]]);
  assert.deepEqual(solve(factory, ["FIFO", "SPT"]).times, [[[1, 6]], [[0, 1]]]);
});

test("같은 작업 종류라도 주문마다 납기가 다르고, EDD는 급한 주문을 먼저 한다", () => {
  const factory = example();
  factory.orders = [{ id: 1, typeId: "a", quantity: 2, due: 100 }, { id: 2, typeId: "a", quantity: 1, due: 5 }];
  const { schedule } = solve(factory, ["EDD", "FIFO"]);
  assert.equal(schedule.length, 6); // 제품 3개 × 공정 2개
  assert.deepEqual(schedule.filter((item) => item.machine === 0).map((item) => item.product), [2, 0, 1]);
});

test("같은 기계에서 이어서 작업하면 이동 시간이 없다", () => {
  const factory = example();
  factory.types[0].steps = [{ machineId: "m1", minutes: 2 }, { machineId: "m1", minutes: 1 }];
  factory.orders = [{ id: 1, typeId: "a", quantity: 1, due: 5 }];
  assert.deepEqual(solve(factory, ["FIFO", "FIFO"]).times, [[[0, 2], [2, 3]]]);
});

// job shop 사이트의 계산 코드로 만들어 둔 결과
const reference = JSON.parse(readFileSync(new URL("./jobshop-results.json", import.meta.url), "utf8"));

for (const rule of Object.keys(RULES)) {
  test(`이동 시간이 0이면 job shop 사이트와 같다: ${rule}`, () => {
    assert.equal(reference.length, 40);
    for (const { name, machineCount, jobs, results } of reference) {
      const { metrics } = solve(
        {
          cellMeters: 0,
          speed: 60,
          machines: Array.from({ length: machineCount }, (_, id) => ({ id, name: `M${id + 1}`, col: id, row: 0 })),
          types: jobs.map((job, id) => ({
            id,
            name: `J${id + 1}`,
            steps: job.operations.map((item) => ({ machineId: item.machine, minutes: item.duration })),
          })),
          orders: jobs.map((job, id) => ({ id, typeId: id, quantity: 1, due: job.due })),
        },
        Array(machineCount).fill(rule),
      );
      assert.equal(metrics.makespan / MINUTE, results[rule].makespan, name);
      assert.equal(metrics.totalTardiness / MINUTE, results[rule].totalTardiness, name);
    }
  });
}

test("검사 코드가 잘못된 스케줄을 잡아낸다", () => {
  const factory = example();
  const broken = (change) => {
    const schedule = simulate(buildProblem(factory), ["FIFO", "FIFO"]);
    return validateSchedule(factory, change(schedule) ?? schedule).join("\n");
  };
  const at = (schedule, product, step) => schedule.find((item) => item.product === product && item.step === step);

  assert.equal(broken(() => {}), "");
  assert.match(broken((s) => s.slice(1)), /빠졌습니다/);
  assert.match(broken((s) => [...s, { ...s[0] }]), /두 번/);
  assert.match(broken((s) => [...s, { ...s[0], product: 9 }]), /주문에 없는/);
  assert.match(broken((s) => void (at(s, 0, 1).machine = 0)), /기계가 다릅니다/);
  assert.match(broken((s) => void (at(s, 0, 1).end += 1)), /작업 시간이 다릅니다/);
  assert.match(
    broken((s) => void Object.assign(at(s, 0, 1), { arrival: 3 * MINUTE, start: 3 * MINUTE, end: 5 * MINUTE })),
    /이동이 끝나기 전에/,
  );
  assert.match(broken((s) => void Object.assign(at(s, 1, 0), { start: MINUTE, end: 2 * MINUTE })), /겹칩니다/);
});

test("잘못된 입력을 알려준다", () => {
  const check = (change) => {
    const factory = example();
    change(factory);
    return checkFactory(factory).join("\n");
  };
  assert.equal(check(() => {}), "");
  assert.match(check((f) => (f.speed = 0)), /이동 속도/);
  assert.match(check((f) => (f.machines[1].col = f.machines[1].row = 0)), /같은 칸/);
  assert.match(check((f) => (f.types[0].steps[0].minutes = NaN)), /작업 시간/);
  assert.match(check((f) => (f.types[0].steps = [])), /공정을 추가/);
  assert.match(check((f) => (f.orders[0].quantity = 1.5)), /수량/);
  assert.match(check((f) => (f.orders[0].quantity = 1000)), /300개까지/);
  assert.match(check((f) => (f.orders = [])), /주문을 추가/);
});
