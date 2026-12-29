// 기계별 규칙 조합을 찾는다. 찾는 방법은 docs/rules.md의 "규칙 조합 찾기"를 따른다.
import { RULES, measure, simulate } from "./simulator.js";

export const MAX_COMBINATIONS = 5000;
const NAMES = Object.keys(RULES);

export function findBestRules(problem, goal, limit = MAX_COMBINATIONS) {
  const allFifo = Array(problem.machineCount).fill("FIFO");
  const { busy } = measure(problem, simulate(problem, allFifo));
  // 쓰지 않는 기계는 규칙을 바꿔도 의미가 없으니 뺀다. 바쁜 기계부터 본다.
  const machines = busy
    .map((_, machine) => machine)
    .filter((machine) => busy[machine] > 0)
    .sort((a, b) => busy[b] - busy[a]);

  let evaluated = 0;
  const evaluate = (rules) => {
    evaluated += 1;
    return {
      rules,
      value: measure(problem, simulate(problem, rules))[goal],
      changes: rules.filter((rule) => rule !== "FIFO").length,
    };
  };
  const isBetter = (a, b) => a.value < b.value || (a.value === b.value && a.changes < b.changes);

  const exhaustive = NAMES.length ** machines.length <= limit;
  let best = null;

  if (exhaustive) {
    const tryAll = (rules, position) => {
      if (position === machines.length) {
        const candidate = evaluate(rules);
        if (best === null || isBetter(candidate, best)) best = candidate;
        return;
      }
      for (const name of NAMES) tryAll(rules.with(machines[position], name), position + 1);
    };
    tryAll(allFifo, 0);
  } else {
    for (const startName of NAMES) {
      let current = evaluate(allFifo.map((rule, machine) => (busy[machine] > 0 ? startName : rule)));
      let improved = true;
      while (improved) {
        improved = false;
        for (const machine of machines) {
          for (const name of NAMES) {
            if (name === current.rules[machine]) continue;
            const candidate = evaluate(current.rules.with(machine, name));
            if (isBetter(candidate, current)) {
              current = candidate;
              improved = true;
            }
          }
        }
      }
      if (best === null || isBetter(current, best)) best = current;
    }
  }

  return { rules: best.rules, exhaustive, evaluated };
}
