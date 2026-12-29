// 오른쪽 인사이트 창. 숫자는 모두 insights.js의 결과에서 가져온다.
import { GOALS } from "../insights.js";
import { $, formatPercent, formatTime, h } from "./dom.js";
import { highlightMachine } from "./layout.js";

const bar = (ratio, className = "") => {
  const fill = h("i", { class: className });
  fill.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
  return h("span", { class: "track" }, fill);
};

export function drawInsights(insights, { stale, onClose }) {
  const goal = GOALS[insights.goal];
  const { status, before, after, machines } = insights;

  const headline = {
    improved: [`▼ ${formatPercent(insights.reduction)}`, `규칙을 바꾸면 ${goal.improved}`],
    similar: ["차이 거의 없음", "규칙을 바꿔도 비슷해요. FIFO로 충분해요"],
    "nothing-to-improve": ["이미 0", "FIFO만 써도 개선할 것이 없어요"],
  }[status];

  const compare = h(
    "div",
    { class: "compare" },
    h("p", {}, goal.measure),
    h("div", { class: "meter" }, h("span", {}, "전부 FIFO"), bar(before === 0 ? 0 : 1, "muted"), h("b", {}, formatTime(before))),
    status === "improved"
      ? h("div", { class: "meter" }, h("span", {}, "추천"), bar(after / before), h("b", {}, formatTime(after)))
      : null,
  );

  const machineRow = (machine, ...children) =>
    h(
      "li",
      {
        class: "meter",
        onpointerenter: () => highlightMachine(machine.id),
        onpointerleave: () => highlightMachine(null),
      },
      h("span", { class: "name", title: machine.name }, machine.name),
      ...children,
    );

  const used = machines.filter((item) => item.used);
  const maxLost = Math.max(1, ...used.map((item) => item.lost ?? 0));
  const rules =
    status === "improved"
      ? h(
          "section",
          {},
          h("h3", {}, "기계별 추천 규칙"),
          h("p", { class: "note" }, "막대: 그 기계만 FIFO로 되돌리면 나빠지는 시간"),
          h(
            "ul",
            {},
            ...used.map((item) =>
              machineRow(
                item,
                h("em", { class: item.rule === "FIFO" ? "rule" : "rule changed" }, item.rule),
                bar((item.lost ?? 0) / maxLost),
                h("b", {}, item.lost === null ? "그대로" : item.isSimilar ? "비슷함" : `+${formatTime(item.lost)}`),
              ),
            ),
          ),
          h("p", { class: "note" }, insights.exhaustive ? `조합 ${insights.evaluated}개를 모두 확인한 최선` : "찾은 것 중 가장 좋은 조합"),
        )
      : null;

  const change = ({ before: from, after: to }) => (to < from ? "좋아짐" : to > from ? "나빠짐" : "그대로");
  const others =
    status === "improved"
      ? h(
          "section",
          {},
          h("h3", {}, "다른 목표는 이렇게 변해요"),
          ...insights.others.map((item) =>
            h(
              "div",
              { class: "other" },
              h("span", {}, GOALS[item.goal].measure),
              h("b", {}, `${formatTime(item.before)} → ${formatTime(item.after)}`),
              h("em", { class: item.after > item.before ? "worse" : "" }, change(item)),
            ),
          ),
        )
      : null;

  const utilization = h(
    "section",
    {},
    h("h3", {}, "기계가 바쁜 정도"),
    h(
      "ul",
      {},
      ...[...used]
        .sort((a, b) => b.utilization - a.utilization)
        .map((item) =>
          machineRow(
            item,
            bar(item.utilization),
            h("b", {}, `${Math.round(item.utilization * 100)}%`),
            h("span", { class: "tag-slot" }, item.id === insights.bottleneckId ? h("strong", { class: "tag" }, "병목") : ""),
          ),
        ),
    ),
  );

  const limits = h(
    "details",
    {},
    h("summary", {}, "입력한 조건에서만 맞는 결과예요"),
    h(
      "ul",
      { class: "assumptions" },
      ...[
        "모든 제품은 처음부터 시작할 수 있어요",
        "작업 시간은 항상 일정해요",
        "고장과 준비 시간은 없어요",
        "운반차와 대기 공간은 충분해요",
      ].map((text) => h("li", {}, text)),
    ),
  );

  const panel = $("insights");
  panel.classList.toggle("stale", stale);
  panel.replaceChildren(
    h(
      "div",
      { class: "panel-head" },
      h("h2", {}, "인사이트"),
      h("button", { type: "button", class: "remove", "aria-label": "인사이트 닫기", onclick: onClose }, "×"),
    ),
    ...(stale ? [h("p", { class: "stale-note", role: "status" }, "입력이 바뀌었어요. 다시 실행 필요")] : []),
    h(
      "div",
      { class: "panel-body" },
      h("div", { class: "headline" }, h("strong", { class: status === "improved" ? "big" : "big calm" }, headline[0]), h("span", {}, headline[1])),
      compare,
      others,
      rules,
      utilization,
      limits,
    ),
  );
}
