// 스케줄이 올바른지 검사한다. simulator.js와 factory.js의 계산을 쓰지 않고,
// 사용자가 입력한 공장 정보에서 정답을 따로 구해 비교한다.
const toUnits = (minutes) => Math.round(minutes * 60_000);

export function validateSchedule(factory, schedule) {
  const errors = [];
  const machineOf = (id) => factory.machines.findIndex((item) => item.id === id);

  // 주문대로라면 있어야 할 제품 목록
  const expected = [];
  for (const [index, order] of factory.orders.entries()) {
    const { steps } = factory.types.find((item) => item.id === order.typeId);
    for (let unit = 1; unit <= order.quantity; unit += 1) {
      expected.push({ label: `주문 ${index + 1}의 ${unit}번째 제품`, steps });
    }
  }

  // 1. 모든 공정이 정확히 한 번, 정해진 기계와 시간으로 들어갔는지
  const placed = expected.map(() => new Map());
  for (const item of schedule) {
    const product = expected[item.product];
    const step = product?.steps[item.step];
    if (!step) {
      errors.push("주문에 없는 공정이 들어 있습니다.");
      continue;
    }
    const label = `${product.label}, ${item.step + 1}번째 공정`;
    if (placed[item.product].has(item.step)) {
      errors.push(`${label}: 두 번 들어갔습니다.`);
      continue;
    }
    placed[item.product].set(item.step, item);
    if (item.machine !== machineOf(step.machineId)) errors.push(`${label}: 기계가 다릅니다.`);
    if (item.end - item.start !== toUnits(step.minutes)) errors.push(`${label}: 작업 시간이 다릅니다.`);
    if (!(item.start >= 0) || !(item.start >= item.arrival)) errors.push(`${label}: 도착하기 전에 시작합니다.`);
  }

  // 2. 공정 순서와 이동 시간을 지켰는지
  expected.forEach(({ label, steps }, product) => {
    steps.forEach((step, index) => {
      const current = placed[product].get(index);
      if (!current) {
        errors.push(`${label}, ${index + 1}번째 공정: 빠졌습니다.`);
        return;
      }
      let earliest = 0;
      if (index > 0) {
        const previous = placed[product].get(index - 1);
        if (!previous) return;
        const from = factory.machines[machineOf(steps[index - 1].machineId)];
        const to = factory.machines[machineOf(step.machineId)];
        const cells = Math.abs(from.col - to.col) + Math.abs(from.row - to.row);
        earliest = previous.end + toUnits((cells * factory.cellMeters) / factory.speed);
      }
      if (current.arrival !== earliest) {
        errors.push(`${label}, ${index + 1}번째 공정: 도착 시각이 앞 공정과 이동 시간에 맞지 않습니다.`);
      }
      if (current.start < earliest) {
        errors.push(`${label}, ${index + 1}번째 공정: 이동이 끝나기 전에 시작합니다.`);
      }
    });
  });

  // 3. 한 기계에서 두 작업이 겹치지 않는지
  factory.machines.forEach((machine, index) => {
    const items = schedule.filter((item) => item.machine === index).sort((a, b) => a.start - b.start);
    for (let i = 1; i < items.length; i += 1) {
      if (items[i].start < items[i - 1].end) errors.push(`${machine.name}: 두 작업이 겹칩니다.`);
    }
  });

  return errors;
}
