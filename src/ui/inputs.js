// 왼쪽 입력 화면: 이동, 기계, 작업 종류, 주문
import { LIMITS } from "../factory.js";
import { $, h } from "./dom.js";
import { COLS, ROWS } from "./routes.js";

const newId = (factory) =>
  1 + Math.max(0, ...[...factory.machines, ...factory.types, ...factory.orders].map((item) => item.id));

function freeCell(machines) {
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      if (!machines.some((item) => item.col === col && item.row === row)) return { col, row };
    }
  }
  return { col: 0, row: 0 };
}

// onChange: 입력이 바뀔 때마다 부른다. notify: 지울 수 없는 이유를 알려준다.
export function drawInputs(factory, { onChange, notify, onReset }) {
  const redraw = () => {
    drawInputs(factory, { onChange, notify, onReset });
    onChange();
  };

  const numberInput = (target, key, label, options = {}) =>
    h("input", {
      type: "number",
      min: 0,
      step: "any",
      "aria-label": label,
      autocomplete: "off",
      value: Number.isFinite(target[key]) ? target[key] : "",
      ...options,
      oninput: (event) => {
        target[key] = event.target.value === "" ? NaN : Number(event.target.value);
        onChange();
      },
    });

  const nameInput = (target, label) =>
    h("input", {
      type: "text",
      maxlength: 12,
      "aria-label": label,
      autocomplete: "off",
      value: target.name,
      oninput: (event) => {
        target.name = event.target.value;
        // 다른 곳의 선택 목록에 있는 이름도 같이 바꾼다.
        for (const option of document.querySelectorAll(`option[data-id="${target.id}"]`)) option.textContent = target.name;
        onChange();
      },
    });

  const select = (target, key, items, label) => {
    const node = h(
      "select",
      {
        "aria-label": label,
        autocomplete: "off",
        onchange: (event) => {
          target[key] = Number(event.target.value);
          onChange();
        },
      },
      ...items.map((item) => h("option", { value: item.id, "data-id": item.id }, item.name)),
    );
    node.value = target[key];
    return node;
  };

  const removeButton = (label, action) =>
    h("button", { type: "button", class: "remove", "aria-label": label, title: label, onclick: action }, "×");
  const addButton = (label, action) => h("button", { type: "button", class: "add", onclick: action }, `+ ${label}`);
  const remove = (list, item) => {
    list.splice(list.indexOf(item), 1);
    redraw();
  };

  const travel = h(
    "div",
    { class: "group" },
    h("h2", {}, "이동"),
    h("label", { class: "inline" }, "한 칸 거리", numberInput(factory, "cellMeters", "한 칸 거리(m)"), "m"),
    h("label", { class: "inline" }, "이동 속도", numberInput(factory, "speed", "이동 속도(분당 m)"), "m/분"),
  );

  const machines = h(
    "div",
    { class: "group" },
    h("h2", {}, "기계"),
    h(
      "div",
      { class: "machine-list" },
      ...factory.machines.map((machine) =>
        h(
          "div",
          { class: "row" },
          nameInput(machine, "기계 이름"),
          removeButton(`${machine.name} 지우기`, () => {
            const users = factory.types.filter((type) => type.steps.some((step) => step.machineId === machine.id));
            if (users.length > 0) {
              notify(`${machine.name}은(는) 작업 ${users.map((type) => type.name).join(", ")}에서 쓰고 있어요. 라우팅에서 먼저 빼 주세요.`);
              return;
            }
            remove(factory.machines, machine);
          }),
        ),
      ),
    ),
    factory.machines.length < LIMITS.machines
      ? addButton("기계 추가", () => {
          factory.machines.push({
            id: newId(factory),
            name: `M${factory.machines.length + 1}`,
            ...freeCell(factory.machines),
          });
          redraw();
        })
      : null,
  );

  const types = h(
    "div",
    { class: "group" },
    h("h2", {}, "작업 종류와 라우팅"),
    ...factory.types.map((type) =>
      h(
        "div",
        { class: "card" },
        h(
          "div",
          { class: "row" },
          nameInput(type, "작업 종류 이름"),
          removeButton(`${type.name} 지우기`, () => {
            if (factory.orders.some((order) => order.typeId === type.id)) {
              notify(`${type.name}은(는) 주문이 있어요. 주문을 먼저 지워 주세요.`);
              return;
            }
            remove(factory.types, type);
          }),
        ),
        h(
          "ol",
          {},
          ...type.steps.map((step, index) =>
            h(
              "li",
              {},
              h(
                "div",
                { class: "row" },
                select(step, "machineId", factory.machines, `${index + 1}번째 공정의 기계`),
                numberInput(step, "minutes", `${index + 1}번째 공정의 작업 시간(분)`),
                "분",
                removeButton(`${index + 1}번째 공정 지우기`, () => remove(type.steps, step)),
              ),
            ),
          ),
        ),
        addButton("공정 추가", () => {
          if (factory.machines.length === 0) {
            notify("기계를 먼저 추가해 주세요.");
            return;
          }
          type.steps.push({ machineId: factory.machines[0].id, minutes: 5 });
          redraw();
        }),
      ),
    ),
    addButton("작업 종류 추가", () => {
      factory.types.push({ id: newId(factory), name: `작업${factory.types.length + 1}`, steps: [] });
      redraw();
    }),
  );

  const orders = h(
    "div",
    { class: "group" },
    h("h2", {}, "주문"),
    h(
      "table",
      {},
      h("thead", {}, h("tr", {}, ...["", "종류", "수량", "납기(분)", ""].map((text) => h("th", { scope: "col" }, text)))),
      h(
        "tbody",
        {},
        ...factory.orders.map((order, index) =>
          h(
            "tr",
            {},
            h("th", { scope: "row" }, String(index + 1)),
            h("td", {}, select(order, "typeId", factory.types, `주문 ${index + 1}의 작업 종류`)),
            h("td", {}, numberInput(order, "quantity", `주문 ${index + 1}의 수량`, { min: 1, step: 1 })),
            h("td", {}, numberInput(order, "due", `주문 ${index + 1}의 납기(분)`)),
            h("td", {}, removeButton(`주문 ${index + 1} 지우기`, () => remove(factory.orders, order))),
          ),
        ),
      ),
    ),
    addButton("주문 추가", () => {
      if (factory.types.length === 0) {
        notify("작업 종류를 먼저 추가해 주세요.");
        return;
      }
      factory.orders.push({ id: newId(factory), typeId: factory.types[0].id, quantity: 1, due: 60 });
      redraw();
    }),
  );

  const reset = h("button", { type: "button", class: "add", onclick: onReset }, "예제 공장으로 되돌리기");
  $("inputs").replaceChildren(machines, types, orders, travel, reset);
}
