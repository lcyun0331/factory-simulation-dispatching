// 사용자가 입력한 공장을 검사하고, 시뮬레이션용 문제로 바꾼다.
//
// factory: {
//   cellMeters, speed(분당 m),
//   machines: [{ id, name, col, row }],
//   types:    [{ id, name, steps: [{ machineId, minutes }] }],
//   orders:   [{ id, typeId, quantity, due(분) }],
// }
//
// 계산에서는 소수 오차를 피하려고 모든 시간을 1/1000초 단위의 정수로 바꿔 쓴다.

export const MINUTE = 60_000;
export const LIMITS = { machines: 20, products: 300, steps: 20, minutes: 100_000 };

export function cellsBetween(a, b) {
  return Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
}

export function travelTime(factory, cells) {
  return Math.round(((cells * factory.cellMeters) / factory.speed) * MINUTE);
}

// 잘못된 입력을 사용자가 읽을 수 있는 문장으로 알려준다. 문제가 없으면 빈 목록.
export function checkFactory(factory) {
  const errors = [];
  const { machines, types, orders } = factory;
  const isTime = (value) => Number.isFinite(value) && value >= 0.01 && value <= LIMITS.minutes;

  if (!Number.isFinite(factory.cellMeters) || factory.cellMeters < 0) {
    errors.push("한 칸의 거리는 0 이상의 숫자로 입력하세요.");
  }
  if (!Number.isFinite(factory.speed) || factory.speed <= 0) {
    errors.push("이동 속도는 0보다 큰 숫자로 입력하세요.");
  }
  if (machines.length === 0) errors.push("기계를 추가하세요.");
  if (machines.length > LIMITS.machines) errors.push(`기계는 ${LIMITS.machines}대까지 넣을 수 있어요.`);
  if (new Set(machines.map((item) => `${item.col},${item.row}`)).size < machines.length) {
    errors.push("같은 칸에 기계가 두 대 있어요. 하나를 옮기세요.");
  }

  const machineIds = new Set(machines.map((item) => item.id));
  for (const type of types) {
    const name = type.name || "이름 없는 작업";
    if (type.steps.length === 0) errors.push(`${name}: 라우팅에 공정을 추가하세요.`);
    if (type.steps.length > LIMITS.steps) errors.push(`${name}: 공정은 ${LIMITS.steps}개까지 넣을 수 있어요.`);
    type.steps.forEach((step, index) => {
      if (!machineIds.has(step.machineId)) errors.push(`${name}: ${index + 1}번째 공정의 기계를 고르세요.`);
      if (!isTime(step.minutes)) errors.push(`${name}: ${index + 1}번째 공정의 작업 시간은 0보다 크게 입력하세요.`);
    });
  }

  if (orders.length === 0) errors.push("주문을 추가하세요.");
  const typeIds = new Set(types.map((item) => item.id));
  let products = 0;
  orders.forEach((order, index) => {
    const name = `주문 ${index + 1}`;
    if (!typeIds.has(order.typeId)) errors.push(`${name}: 작업 종류를 고르세요.`);
    if (!Number.isInteger(order.quantity) || order.quantity < 1) {
      errors.push(`${name}: 수량은 1 이상의 정수로 입력하세요.`);
    } else {
      products += order.quantity;
    }
    if (!Number.isFinite(order.due) || order.due < 0 || order.due > LIMITS.minutes) {
      errors.push(`${name}: 납기는 0 이상의 숫자로 입력하세요.`);
    }
  });
  if (products > LIMITS.products) {
    errors.push(`제품은 모두 합쳐 ${LIMITS.products}개까지 넣을 수 있어요. (지금 ${products}개)`);
  }
  return errors;
}

// 주문 수량만큼 제품을 하나씩 만든다. 기계는 목록에서의 순서(번호)로 가리킨다.
export function buildProblem(factory) {
  const machineIndex = new Map(factory.machines.map((item, index) => [item.id, index]));
  const typeById = new Map(factory.types.map((item) => [item.id, item]));

  const products = factory.orders.flatMap((order, orderIndex) => {
    const operations = typeById.get(order.typeId).steps.map((step) => ({
      machine: machineIndex.get(step.machineId),
      duration: Math.round(step.minutes * MINUTE),
    }));
    return Array.from({ length: order.quantity }, (_, unit) => ({
      order: orderIndex,
      unit,
      due: Math.round(order.due * MINUTE),
      operations,
    }));
  });

  return {
    machineCount: factory.machines.length,
    products,
    travel: factory.machines.map((from) =>
      factory.machines.map((to) => travelTime(factory, cellsBetween(from, to))),
    ),
  };
}
