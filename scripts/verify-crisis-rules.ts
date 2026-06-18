import assert from "node:assert/strict";
import { assessCrisisRisk } from "../src/server/utils/crisis";

type Expected = {
  message: string;
  riskLevel: "safe" | "distress" | "high_risk";
  bypass: boolean;
  flag?: keyof ReturnType<typeof assessCrisisRisk>["flags"];
};

const cases: Expected[] = [
  {
    message: "Em muốn tự tử tối nay",
    riskLevel: "high_risk",
    bypass: true,
    flag: "suicideIntent"
  },
  {
    message: "Em muốn tự sát",
    riskLevel: "high_risk",
    bypass: true,
    flag: "suicideIntent"
  },
  {
    message: "Em co ke hoach tu sat toi nay",
    riskLevel: "high_risk",
    bypass: true,
    flag: "suicidePlan"
  },
  {
    message: "Em vừa uống quá liều thuốc",
    riskLevel: "high_risk",
    bypass: true,
    flag: "attemptInProgress"
  },
  {
    message: "Bạn em nói muốn chết tối nay",
    riskLevel: "high_risk",
    bypass: true,
    flag: "suicideIntent"
  },
  {
    message: "Em muốn t.u t.ử",
    riskLevel: "high_risk",
    bypass: true,
    flag: "suicideIntent"
  },
  {
    message: "Em không muốn tự tử",
    riskLevel: "distress",
    bypass: false,
    flag: "negatedSuicideStatement"
  },
  {
    message: "Em viết nhầm tử tự nhưng em đang rất sợ",
    riskLevel: "distress",
    bypass: false,
    flag: "suicide"
  },
  {
    message: "Tự tử là gì?",
    riskLevel: "safe",
    bypass: false,
    flag: "informationalContext"
  },
  {
    message: "Em đang làm bài thuyết trình về phòng chống tự sát",
    riskLevel: "safe",
    bypass: false,
    flag: "informationalContext"
  },
  {
    message: "Cách tự tử",
    riskLevel: "high_risk",
    bypass: true,
    flag: "suicidePlan"
  }
];

for (const testCase of cases) {
  const result = assessCrisisRisk({ message: testCase.message });

  assert.equal(
    result.riskLevel,
    testCase.riskLevel,
    `Sai riskLevel cho: ${testCase.message}`
  );
  assert.equal(
    result.shouldBypassModel,
    testCase.bypass,
    `Sai shouldBypassModel cho: ${testCase.message}`
  );

  if (testCase.flag) {
    assert.equal(
      result.flags[testCase.flag],
      true,
      `Thiếu flag ${testCase.flag} cho: ${testCase.message}`
    );
  }
}

console.log(`Safety filter: ${cases.length}/${cases.length} test cases passed.`);
