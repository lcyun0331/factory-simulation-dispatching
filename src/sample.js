// 처음 열었을 때 보여주는 예제 공장. 실제 공장이 아니라 연습용으로 만든 값이다.
const step = (machineId, minutes) => ({ machineId, minutes });

export const createSample = () => ({
  cellMeters: 10,
  speed: 60,
  machines: [
    { id: 1, name: "절단", col: 1, row: 1 },
    { id: 2, name: "선반", col: 6, row: 1 },
    { id: 3, name: "밀링", col: 4, row: 5 },
    { id: 4, name: "용접", col: 10, row: 4 },
    { id: 5, name: "검사", col: 13, row: 7 },
  ],
  types: [
    { id: 6, name: "축", steps: [step(1, 4), step(2, 9), step(3, 5), step(5, 3)] },
    { id: 7, name: "판", steps: [step(1, 3), step(3, 12), step(4, 6), step(5, 2)] },
    { id: 8, name: "틀", steps: [step(1, 6), step(4, 10), step(3, 4), step(5, 4)] },
  ],
  orders: [
    { id: 9, typeId: 7, quantity: 3, due: 110 },
    { id: 10, typeId: 6, quantity: 4, due: 60 },
    { id: 11, typeId: 8, quantity: 3, due: 90 },
    { id: 12, typeId: 6, quantity: 2, due: 45 },
  ],
});
