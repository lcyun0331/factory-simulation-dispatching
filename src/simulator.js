// 시뮬레이션 계산. 규칙의 뜻과 가정은 docs/rules.md에 있다.
//
// problem:  factory.js의 buildProblem 결과
// rules:    기계마다 쓸 규칙 이름의 목록
// schedule: [{ product, step, machine, arrival, start, end }]

// 점수가 가장 작은 제품을 먼저 한다.
export const RULES = {
  FIFO: (product) => product.arrival,
  SPT: (product) => product.operations[product.next].duration,
  EDD: (product) => product.due,
  MWKR: (product) => -product.remaining, // 남은 작업 시간이 클수록 먼저
};

export function simulate(problem, rules) {
  const schedule = [];
  const freeAt = Array(problem.machineCount).fill(0);
  const queues = freeAt.map(() => []); // 그 기계로 오는 중이거나 도착해 기다리는 제품
  const nextStart = freeAt.map(() => Infinity); // 그 기계가 다음 작업을 시작할 수 있는 시각

  const updateNextStart = (machine) => {
    const firstArrival = queues[machine].reduce((first, item) => Math.min(first, item.arrival), Infinity);
    nextStart[machine] = Math.max(freeAt[machine], firstArrival);
  };

  problem.products.forEach((product, index) => {
    queues[product.operations[0].machine].push({
      index,
      due: product.due,
      operations: product.operations,
      next: 0,
      arrival: 0,
      remaining: product.operations.reduce((sum, item) => sum + item.duration, 0),
    });
  });
  queues.forEach((_, machine) => updateNextStart(machine));

  while (true) {
    // 가장 먼저 일을 시작할 수 있는 기계를 고른다.
    const now = Math.min(...nextStart);
    if (now === Infinity) return schedule;
    const machine = nextStart.indexOf(now);
    const queue = queues[machine];
    const score = RULES[rules[machine]];

    // 이미 도착한 제품 중에서 규칙으로 하나를 뽑는다.
    let chosen = null;
    let chosenScore = 0;
    for (const item of queue) {
      if (item.arrival > now) continue;
      const itemScore = score(item);
      if (
        chosen === null ||
        itemScore < chosenScore ||
        (itemScore === chosenScore && item.index < chosen.index)
      ) {
        chosen = item;
        chosenScore = itemScore;
      }
    }

    const { duration } = chosen.operations[chosen.next];
    const end = now + duration;
    schedule.push({ product: chosen.index, step: chosen.next, machine, arrival: chosen.arrival, start: now, end });
    queue.splice(queue.indexOf(chosen), 1);
    freeAt[machine] = end;

    chosen.next += 1;
    chosen.remaining -= duration;
    if (chosen.next < chosen.operations.length) {
      const target = chosen.operations[chosen.next].machine;
      chosen.arrival = end + problem.travel[machine][target];
      queues[target].push(chosen);
      updateNextStart(target);
    }
    updateNextStart(machine);
  }
}

// 결과를 숫자로 요약한다. 시간은 모두 1/1000초 단위.
export function measure(problem, schedule) {
  const completion = problem.products.map(() => 0);
  const busy = Array(problem.machineCount).fill(0);
  const waiting = Array(problem.machineCount).fill(0);
  for (const item of schedule) {
    completion[item.product] = Math.max(completion[item.product], item.end);
    busy[item.machine] += item.end - item.start;
    waiting[item.machine] += item.start - item.arrival;
  }
  return {
    makespan: Math.max(...completion),
    totalTardiness: problem.products.reduce(
      (sum, product, index) => sum + Math.max(0, completion[index] - product.due),
      0,
    ),
    averageWait: waiting.reduce((sum, value) => sum + value, 0) / problem.products.length,
    completion,
    busy,
    waiting,
  };
}
