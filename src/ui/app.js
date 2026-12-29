// 화면 전체를 연결한다.
import { checkFactory, travelTime } from "../factory.js";
import { GOALS } from "../insights.js";
import { createSample } from "../sample.js";
import { $, formatTime, h, hideTooltip } from "./dom.js";
import { drawGantt } from "./gantt.js";
import { drawInputs } from "./inputs.js";
import { drawInsights } from "./insights-panel.js";
import { drawLayout, drawRouteFilter } from "./layout.js";

const SAVE_KEY = "factory-simulation-v1";

// 새로고침해도 입력이 남도록 이 브라우저에만 저장한다.
function loadFactory() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (saved?.machines && saved.types && saved.orders) return saved;
  } catch {
    // 저장된 내용을 읽을 수 없으면 예제로 시작한다.
  }
  return createSample();
}

let factory = loadFactory();
let result = null; // { insights, factory } 마지막으로 끝난 시뮬레이션
let stale = false;
let revision = 0; // 입력이 바뀔 때마다 1씩 늘어난다
let worker = null;
let selectedId = null; // 배치도에서 경로를 볼 작업. null이면 전체

function showErrors(messages) {
  $("error").hidden = messages.length === 0;
  $("error").replaceChildren(...messages.slice(0, 5).map((text) => h("p", {}, text)));
}

function drawCenter() {
  const current = result && !stale ? result.insights : null;
  if (!factory.types.some((type) => type.id === selectedId)) selectedId = null; // 지운 작업이면 전체로
  drawRouteFilter(factory, selectedId, (id) => {
    selectedId = id;
    drawCenter();
  });
  drawLayout(factory, current, {
    selectedId,
    onMove: (machine, target) => {
      Object.assign(machine, target);
      onChange();
    },
  });
  $("ramp").hidden = current === null;

  const valid = factory.speed > 0 && factory.cellMeters >= 0;
  $("scale").textContent = valid
    ? `한 칸 = ${factory.cellMeters}m = ${formatTime(travelTime(factory, 1))}`
    : "한 칸 거리와 이동 속도를 입력하세요";
}

function openPanel(open) {
  $("insights").hidden = !open;
  $("workspace").classList.toggle("with-insights", open);
  $("toggle").textContent = open ? "인사이트 닫기" : "인사이트 보기";
  $("toggle").setAttribute("aria-expanded", String(open));
  if (result && !stale) drawGantt(result.factory, result.insights); // 폭이 바뀌었으니 다시 그린다
}

function drawPanel() {
  drawInsights(result.insights, { stale, onClose: () => openPanel(false) });
}

function markStale() {
  revision += 1;
  if (!result || stale) return;
  stale = true;
  hideTooltip();
  $("gantt").hidden = true;
  drawPanel();
}

function onChange() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(factory));
  } catch {
    // 저장할 수 없는 브라우저에서도 시뮬레이션은 할 수 있다.
  }
  showErrors([]);
  markStale();
  drawCenter();
}

function finish() {
  worker?.terminate();
  worker = null;
  $("run").disabled = false;
  $("run").textContent = "시뮬레이션 시작";
}

function run() {
  const errors = checkFactory(factory);
  showErrors(errors);
  if (errors.length > 0) return;

  const input = structuredClone(factory);
  const startedAt = revision;
  $("run").disabled = true;
  $("run").textContent = "계산 중…";
  worker = new Worker(new URL("../worker.js", import.meta.url), { type: "module" });
  worker.addEventListener("message", ({ data }) => {
    finish();
    if (data.error) {
      showErrors([data.error]);
      return;
    }
    result = { insights: data.insights, factory: input };
    stale = revision !== startedAt; // 계산하는 동안 입력이 바뀌었는지
    $("toggle").disabled = false;
    drawPanel();
    drawCenter();
    openPanel(true);
  });
  worker.addEventListener("error", () => {
    finish();
    showErrors(["시뮬레이션을 실행하지 못했어요. 새로고침한 뒤 다시 해 보세요."]);
  });
  worker.postMessage({ factory: input, goal: $("goal").value });
}

function drawAllInputs() {
  drawInputs(factory, {
    onChange,
    notify: (message) => showErrors([message]),
    onReset: () => {
      if (!confirm("지금 입력한 내용이 사라져요. 예제 공장으로 되돌릴까요?")) return;
      factory = createSample();
      drawAllInputs();
      onChange();
    },
  });
}

$("goal").append(...Object.entries(GOALS).map(([value, { name }]) => h("option", { value }, name)));
$("goal").value = "totalTardiness";
$("goal").addEventListener("change", () => {
  markStale();
  drawCenter();
});
$("run").addEventListener("click", run);
$("toggle").addEventListener("click", () => openPanel($("insights").hidden));
addEventListener("resize", () => {
  if (result && !stale) drawGantt(result.factory, result.insights);
});

drawAllInputs();
drawCenter();
