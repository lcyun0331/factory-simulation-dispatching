// 시뮬레이션 결과를 인사이트로 바꾼다. 기준은 docs/rules.md의 "인사이트"를 따른다.
import { buildProblem } from "./factory.js";
import { findBestRules } from "./optimizer.js";
import { measure, simulate } from "./simulator.js";
import { validateSchedule } from "./validator.js";

export const GOALS = {
  makespan: { name: "빨리 끝내기", measure: "모두 끝나는 시간", improved: "빨라져요" },
  totalTardiness: { name: "납기 지키기", measure: "납기에 늦은 시간의 합", improved: "덜 늦어요" },
  averageWait: { name: "대기 줄이기", measure: "제품 하나의 평균 대기", improved: "덜 기다려요" },
};

const SMALL_TOTAL = 0.02; // 전체 효과가 이보다 작으면 추천하지 않는다
const SMALL_MACHINE = 0.01; // 기계별 효과가 이보다 작으면 "비슷하다"

export function createInsights(factory, goal, runSimulation = simulate) {
  const problem = buildProblem(factory);

  // 화면에 나갈 숫자는 모두 이 함수를 거친다. 검사를 통과하지 못하면 멈춘다.
  const run = (rules) => {
    const schedule = runSimulation(problem, rules);
    const errors = validateSchedule(factory, schedule);
    if (errors.length > 0) {
      throw new Error(`스케줄이 검사를 통과하지 못해 결과를 보여주지 않습니다.\n${errors.slice(0, 3).join("\n")}`);
    }
    return { rules, schedule, metrics: measure(problem, schedule) };
  };

  const allFifo = factory.machines.map(() => "FIFO");
  const before = run(allFifo);
  const search = findBestRules(problem, goal);
  const found = run(search.rules);

  const beforeValue = before.metrics[goal];
  const reduction = beforeValue === 0 ? 0 : (beforeValue - found.metrics[goal]) / beforeValue;
  let status = "improved";
  if (beforeValue === 0) status = "nothing-to-improve";
  else if (reduction < SMALL_TOTAL) status = "similar";

  // 차이가 작으면 규칙을 바꾸라고 하지 않고 FIFO를 그대로 둔다.
  const after = status === "improved" ? found : before;
  const { metrics } = after;

  const machines = factory.machines.map((machine, index) => {
    const rule = after.rules[index];
    // 이 기계만 FIFO로 되돌렸을 때 나빠지는 정도. 추천 결과가 0이어도 계산되게 "모두 FIFO"의 값으로 나눈다.
    const lost = rule === "FIFO" ? null : run(after.rules.with(index, "FIFO")).metrics[goal] - metrics[goal];
    const effect = lost === null ? null : lost / beforeValue;
    return {
      id: machine.id,
      name: machine.name,
      rule,
      used: metrics.busy[index] > 0,
      utilization: metrics.busy[index] / metrics.makespan,
      lost, // 나빠지는 시간
      effect, // 나빠지는 비율
      isSimilar: effect !== null && effect < SMALL_MACHINE,
    };
  });

  return {
    goal,
    status,
    reduction,
    exhaustive: search.exhaustive,
    evaluated: search.evaluated,
    before: beforeValue,
    after: metrics[goal],
    // 고르지 않은 목표가 어떻게 변하는지. 한쪽이 좋아지면 다른 쪽이 나빠질 수 있다.
    others: Object.keys(GOALS)
      .filter((name) => name !== goal)
      .map((name) => ({ goal: name, before: before.metrics[name], after: metrics[name] })),
    machines,
    bottleneckId: machines.reduce((top, item) => (item.utilization > top.utilization ? item : top)).id,
    schedule: after.schedule,
    completion: metrics.completion,
    makespan: metrics.makespan,
    products: problem.products.map(({ order, unit, due }) => ({ order, unit, due })),
  };
}
