// 배치도 아래의 간트 차트
import { MINUTE } from "../factory.js";
import { $, formatTime, h, hideTooltip, s, showTooltip } from "./dom.js";

// 눈금 간격을 1, 2, 5 × 10ⁿ분 가운데서 고른다.
function tickStep(max, count) {
  const rough = max / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  return power * [1, 2, 5, 10].find((unit) => unit * power >= rough);
}

export function drawGantt(factory, insights) {
  const container = $("gantt");
  container.hidden = false;
  const width = Math.max(300, container.clientWidth);
  const left = 64;
  const right = 16;
  const rowHeight = 32;
  const barHeight = 24;
  const bottom = 6 + factory.machines.length * rowHeight;
  const x = (time) => left + (time / insights.makespan) * (width - left - right);
  const isLate = (product) => insights.completion[product] > insights.products[product].due;
  const typeOf = (product) =>
    factory.types.find((item) => item.id === factory.orders[insights.products[product].order].typeId);

  const chart = s("svg", { width, height: bottom + 24, role: "img", "aria-label": "기계별 작업 일정 간트 차트" });
  const minutes = insights.makespan / MINUTE;
  const step = tickStep(minutes, width / 90);
  for (let i = 0; i * step <= minutes; i += 1) {
    const at = x(i * step * MINUTE);
    chart.append(
      s("line", { class: "grid", x1: at, x2: at, y1: 6, y2: bottom }),
      s("text", { x: at, y: bottom + 18, "text-anchor": "middle" }, `${Number((i * step).toFixed(3))}분`),
    );
  }
  factory.machines.forEach((machine, index) => {
    const name = machine.name.length > 4 ? `${machine.name.slice(0, 3)}…` : machine.name;
    chart.append(s("text", { x: left - 8, y: 6 + index * rowHeight + 20, "text-anchor": "end" }, name));
  });

  const focus = (product) => {
    chart.classList.toggle("focusing", product !== null);
    for (const node of chart.querySelectorAll(".bar")) {
      node.classList.toggle("active", Number(node.dataset.product) === product);
    }
  };

  for (const item of insights.schedule) {
    const { order, unit, due } = insights.products[item.product];
    const late = isLate(item.product);
    const barX = x(item.start) + 1;
    const barWidth = Math.max(1, x(item.end) - x(item.start) - 2);
    const y = 6 + item.machine * rowHeight + (rowHeight - barHeight) / 2;
    const label = `${order + 1}-${unit + 1}`;
    const end = insights.completion[item.product];
    chart.append(
      s(
        "g",
        {
          class: late ? "bar late" : "bar",
          "data-product": item.product,
          onpointerenter: () => focus(item.product),
          onpointermove: (event) =>
            showTooltip(event, [
              `주문 ${order + 1}의 ${unit + 1}번째 제품 (${typeOf(item.product).name})`,
              `${factory.machines[item.machine].name}: ${formatTime(item.start)} ~ ${formatTime(item.end)}`,
              `기다린 시간 ${formatTime(item.start - item.arrival)}`,
              `완료 ${formatTime(end)} / 납기 ${formatTime(due)}${late ? ` → ${formatTime(end - due)} 늦음` : ""}`,
            ]),
          onpointerleave: () => {
            focus(null);
            hideTooltip();
          },
        },
        s("rect", { x: barX, y, width: barWidth, height: barHeight, rx: Math.min(4, barWidth / 2) }),
        late && barWidth > 8
          ? s("line", { x1: barX + 3, x2: barX + barWidth - 3, y1: y + barHeight - 3, y2: y + barHeight - 3 })
          : null,
        barWidth > label.length * 7 + 4
          ? s("text", { x: barX + barWidth / 2, y: y + 16, "text-anchor": "middle" }, label)
          : null,
      ),
    );
  }

  container.replaceChildren(
    h("h2", {}, "작업 일정"),
    h(
      "p",
      { class: "legend" },
      h("span", {}, h("i", {}), "납기를 지킨 제품"),
      h("span", {}, h("i", { class: "late" }), "늦은 제품 (아래에 흰 줄)"),
      h("span", {}, "막대의 글씨: 주문-제품 번호"),
    ),
    chart,
  );
}
