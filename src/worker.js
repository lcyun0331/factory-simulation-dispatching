// 계산하는 동안 화면이 멈추지 않게 따로 실행한다.
import { createInsights } from "./insights.js";

addEventListener("message", ({ data }) => {
  try {
    postMessage({ insights: createInsights(data.factory, data.goal) });
  } catch (error) {
    postMessage({ error: error.message });
  }
});
