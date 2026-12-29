// 화면 요소를 만드는 도구와 표시 형식
export const $ = (id) => document.getElementById(id);

function fill(node, attributes, children) {
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined || value === false) continue;
    if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value === true ? "" : value);
  }
  node.append(...children.filter((child) => child !== null));
  return node;
}

export const h = (tag, attributes = {}, ...children) => fill(document.createElement(tag), attributes, children);
export const s = (tag, attributes = {}, ...children) =>
  fill(document.createElementNS("http://www.w3.org/2000/svg", tag), attributes, children);

// 1/1000초 단위의 시간을 읽기 쉽게 바꾼다. 예: 90000 → "1분 30초"
export function formatTime(value) {
  const seconds = Math.round(value / 1000);
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return `${rest}초`;
  return rest === 0 ? `${minutes}분` : `${minutes}분 ${rest}초`;
}

export const formatPercent = (value) => `${(value * 100).toFixed(value < 0.1 ? 1 : 0)}%`;

// 가동률을 색 다섯 단계로 바꾼다. 진할수록 바쁘다.
const RAMP = ["#cce3fd", "#84b9f3", "#2370cd", "#1757ac", "#0e3d7e"];
export function utilizationColor(value) {
  const step = Math.min(RAMP.length - 1, Math.floor(value * RAMP.length));
  return { fill: RAMP[step], ink: step < 2 ? "#191919" : "#ffffff" };
}

export function showTooltip(event, lines) {
  const tooltip = $("tooltip");
  tooltip.textContent = lines.join("\n");
  tooltip.hidden = false;
  const { width, height } = tooltip.getBoundingClientRect();
  const above = event.clientY - height - 14;
  tooltip.style.left = `${Math.max(8, Math.min(event.clientX + 14, innerWidth - width - 8))}px`;
  tooltip.style.top = `${above < 8 ? event.clientY + 18 : above}px`;
}

export const hideTooltip = () => ($("tooltip").hidden = true);
