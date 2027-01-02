import { expect, it } from "vitest";
import { pickMain } from "./todayMain";

it("always gives exactly one next action", () => {
  const s = { openMission: false, missionWaiting: true, answeredBefore: true, journey: true, mistakesDue: 3 };
  expect(pickMain({ ...s, openMission: true })).toBe("resume");
  expect(pickMain({ ...s, answeredBefore: false })).toBe("journey");
  expect(pickMain(s)).toBe("mission");
  expect(pickMain({ ...s, missionWaiting: false })).toBe("mistakes");
  expect(pickMain({ ...s, missionWaiting: false, mistakesDue: 0 })).toBe("journey");
  expect(pickMain({ openMission: false, missionWaiting: false, answeredBefore: false, journey: false, mistakesDue: 0 })).toBe("practice");
});
