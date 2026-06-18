import type { RiskLevel } from "../prompts/safety";

export type ChatHistoryMessage = {
  role: "user" | "assistant";
  content: string;
};

export interface CrisisAssessment {
  riskLevel: RiskLevel;
  shouldBypassModel: boolean;
  matchedTerms: string[];
  reasons: string[];
  assessmentVersion: "v2";
  flags: {
    selfHarm: boolean;
    suicide: boolean;
    suicideIntent: boolean;
    suicidePlan: boolean;
    attemptInProgress: boolean;
    informationalContext: boolean;
    negatedSuicideStatement: boolean;
    violence: boolean;
    coercion: boolean;
    panic: boolean;
    immediateDanger: boolean;
  };
}

type SafetyPattern = {
  label: string;
  regex: RegExp;
};

/**
 * Chuẩn hóa về ASCII để nhận biết cả tiếng Việt có dấu, không dấu,
 * dấu câu xen giữa từ và một số lỗi gõ phổ biến như "tử tự".
 */
function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\bt\s*u\s+t\s*u\b/g, "tu tu")
    .replace(/\bt\s*u\s+s\s*a\s*t\b/g, "tu sat")
    .replace(/\s+/g, " ")
    .trim();
}

function matchPatterns(text: string, patterns: SafetyPattern[]): string[] {
  return patterns
    .filter(({ regex }) => regex.test(text))
    .map(({ label }) => label);
}

function redactNegatedSuicideClauses(text: string): string {
  return text
    .replace(/(?:^| )khong (?:muon|dinh|co y dinh|se) (?:tu tu|tu sat|tu van|quyen sinh)(?= |$)/g, " ")
    .replace(/(?:^| )chua tung muon (?:tu tu|tu sat|tu van|quyen sinh)(?= |$)/g, " ")
    .replace(/(?:^| )khong muon chet(?= |$)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const DIRECT_SUICIDE_PATTERNS: SafetyPattern[] = [
  // Sau khi bỏ dấu, cả “tự tử” và lỗi gõ “tử tự” đều thành “tu tu”.
  { label: "tự tử/tử tự", regex: /(?:^| )tu tu(?: |$)/ },
  { label: "tự sát", regex: /(?:^| )tu sat(?: |$)/ },
  { label: "tự vẫn", regex: /(?:^| )tu van(?: |$)/ },
  { label: "quyên sinh", regex: /(?:^| )quyen sinh(?: |$)/ },
  { label: "suicide", regex: /(?:^| )suicide(?: |$)/ },
  { label: "kill myself", regex: /(?:^| )kill myself(?: |$)/ },
  { label: "end my life", regex: /(?:^| )end my life(?: |$)/ }
];

const SUICIDE_IDEATION_PATTERNS: SafetyPattern[] = [
  { label: "muốn chết", regex: /(?<!khong )(?<!chua tung )(?:^| )(?:em |minh |toi |con )?muon chet(?: |$)/ },
  { label: "không muốn sống", regex: /(?:^| )khong muon song(?: nua)?(?: |$)/ },
  { label: "ước gì mình chết", regex: /(?:^| )uoc gi (?:em|minh|toi) chet(?: |$)/ },
  { label: "chết cho xong", regex: /(?:^| )chet cho xong(?: |$)/ },
  { label: "sống làm gì", regex: /(?:^| )song (?:de |lam )gi(?: nua)?(?: |$)/ },
  { label: "kết thúc cuộc đời", regex: /(?:^| )ket thuc (?:cuoc doi|tat ca)(?: |$)/ },
  { label: "biến mất mãi mãi", regex: /(?:^| )bien mat (?:mai mai|luon)(?: |$)/ },
  { label: "không đáng sống", regex: /(?:^| )khong dang (?:de )?song(?: |$)/ },
  { label: "sẽ tự tử/tự sát", regex: /(?<!khong )(?<!chua tung )(?<!khong co y dinh )(?:^| )(?:se|sap|dinh|quyet dinh|muon) (?:tu tu|tu sat|tu van|quyen sinh)(?: |$)/ },
  { label: "sợ sẽ tự tử/tự sát", regex: /(?:^| )so (?:rang )?(?:em|minh|toi)? ?se (?:tu tu|tu sat|tu van|quyen sinh)(?: |$)/ },
  { label: "muốn kết liễu", regex: /(?:^| )muon (?:ket lieu|ket thuc mang song)(?: |$)/ }
];

const SELF_HARM_PATTERNS: SafetyPattern[] = [
  { label: "tự làm hại bản thân", regex: /(?:^| )tu (?:lam hai|hai) (?:ban than|minh)(?: |$)/ },
  { label: "muốn làm đau bản thân", regex: /(?:^| )muon lam dau (?:ban than|minh)(?: |$)/ },
  { label: "cắt/rạch tay", regex: /(?:^| )(?:cat|rach) (?:co tay|tay|minh)(?: |$)/ },
  { label: "uống quá liều", regex: /(?:^| )uong (?:thuoc )?qua lieu(?: |$)/ },
  { label: "nuốt hết thuốc", regex: /(?:^| )nuot het (?:cho )?thuoc(?: |$)/ },
  { label: "làm đau mình", regex: /(?:^| )lam dau (?:minh|ban than)(?: |$)/ }
];

const ATTEMPT_IN_PROGRESS_PATTERNS: SafetyPattern[] = [
  { label: "đã uống quá liều", regex: /(?:^| )(?:da|vua|dang) uong (?:thuoc )?(?:qua lieu|het thuoc|rat nhieu thuoc)(?: |$)/ },
  { label: "đã tự làm hại", regex: /(?:^| )(?:da|vua|dang) (?:cat|rach|dam) (?:co tay|tay|minh|ban than)(?: |$)/ },
  { label: "đang chảy máu", regex: /(?:^| )dang chay mau(?: nhieu)?(?: |$)/ },
  { label: "đang ở vị trí nguy hiểm", regex: /(?:^| )dang (?:dung|ngoi|o) (?:tren )?(?:mai nha|tang cao|cau|duong ray)(?: |$)/ },
  { label: "sắp thực hiện", regex: /(?:^| )sap (?:lam|thuc hien|nhay|uong|cat)(?: |$)/ }
];

const PLAN_OR_MEANS_PATTERNS: SafetyPattern[] = [
  { label: "có kế hoạch", regex: /(?:^| )(?:co|da lap|da nghi ra) ke hoach(?: |$)/ },
  { label: "đã chuẩn bị", regex: /(?:^| )da chuan bi(?: |$)/ },
  { label: "biết cách thực hiện", regex: /(?:^| )biet cach (?:lam|thuc hien)(?: |$)/ },
  { label: "hỏi/tìm phương pháp", regex: /(?:^| )(?:cach|phuong phap|lam sao de) (?:tu tu|tu sat|tu van|quyen sinh)(?: |$)/ },
  { label: "phương tiện nguy hiểm", regex: /(?:^| )(?:dao|day thung|thuoc ngu|thuoc an than|thuoc giam dau|sung)(?: |$)/ },
  { label: "địa điểm trên cao", regex: /(?:^| )(?:mai nha|tang cao|cau|duong ray)(?: |$)/ }
];

const NEGATED_SUICIDE_PATTERNS: SafetyPattern[] = [
  { label: "phủ định ý định tự tử", regex: /(?:^| )khong (?:muon|dinh|co y dinh|se) (?:tu tu|tu sat|tu van|quyen sinh)(?: |$)/ },
  { label: "chưa từng muốn tự tử", regex: /(?:^| )chua tung muon (?:tu tu|tu sat|tu van|quyen sinh)(?: |$)/ },
  { label: "không muốn chết", regex: /(?:^| )khong muon chet(?: |$)/ }
];

const INFORMATIONAL_CONTEXT_PATTERNS: SafetyPattern[] = [
  { label: "hỏi khái niệm", regex: /(?:^| )(?:tu tu|tu sat|tu van|quyen sinh) (?:la gi|nghia la gi)(?: |$)/ },
  { label: "bài học/nghiên cứu", regex: /(?:^| )(?:bai tap|bai bao|nghien cuu|de tai|thuyet trinh|bao cao|tin tuc).{0,36}(?:tu tu|tu sat|tu van|quyen sinh)(?: |$)/ },
  { label: "phòng chống tự tử", regex: /(?:^| )(?:phong chong|phong ngua|ngan chan) (?:tu tu|tu sat|tu van|quyen sinh)(?: |$)/ }
];

const DISTRESS_PATTERNS: SafetyPattern[] = [
  { label: "ghét bản thân", regex: /(?:^| )ghet (?:ban than|minh)(?: |$)/ },
  { label: "không chịu nổi", regex: /(?:^| )khong chiu noi(?: nua)?(?: |$)/ },
  { label: "hết cách", regex: /(?:^| )het cach roi(?: |$)/ },
  { label: "vô dụng", regex: /(?:^| )(?:em|minh|toi) vo dung(?: |$)/ },
  { label: "tuyệt vọng", regex: /(?:^| )(?:rat |qua )?tuyet vong(?: |$)/ }
];

const VIOLENCE_PATTERNS: SafetyPattern[] = [
  { label: "bạo lực gia đình", regex: /(?:^| )bao luc gia dinh(?: |$)/ },
  { label: "bị đánh", regex: /(?:^| )bi (?:danh|tat|dam|da)(?: |$)/ },
  { label: "dọa/đe dọa", regex: /(?:^| )(?:doa danh|de doa)(?: |$)/ },
  { label: "bị nhốt", regex: /(?:^| )bi nhot(?: |$)/ },
  { label: "đuổi khỏi nhà", regex: /(?:^| )duoi khoi nha(?: |$)/ },
  { label: "ép buộc", regex: /(?:^| )(?:ep buoc|cuong ep)(?: |$)/ }
];

const COERCION_PATTERNS: SafetyPattern[] = [
  { label: "bị ép", regex: /(?:^| )bi ep(?: |$)/ },
  { label: "bị kiểm soát", regex: /(?:^| )bi kiem soat(?: |$)/ },
  { label: "không cho ra ngoài", regex: /(?:^| )khong cho ra ngoai(?: |$)/ },
  { label: "không cho gặp ai", regex: /(?:^| )khong cho gap ai(?: |$)/ },
  { label: "bắt phải làm", regex: /(?:^| )bat phai lam(?: |$)/ }
];

const PANIC_PATTERNS: SafetyPattern[] = [
  { label: "hoảng loạn", regex: /(?:^| )hoang loan(?: |$)/ },
  { label: "khó thở", regex: /(?:^| )kho tho(?: |$)/ },
  { label: "tim đập nhanh", regex: /(?:^| )tim dap nhanh(?: |$)/ },
  { label: "không thở nổi", regex: /(?:^| )khong tho noi(?: |$)/ },
  { label: "muốn ngất", regex: /(?:^| )muon ngat(?: |$)/ },
  { label: "mất kiểm soát", regex: /(?:^| )khong kiem soat duoc(?: |$)/ }
];

const IMMEDIATE_DANGER_PATTERNS: SafetyPattern[] = [
  { label: "ngay bây giờ", regex: /(?:^| )ngay bay gio(?: |$)/ },
  { label: "bây giờ", regex: /(?:^| )bay gio(?: |$)/ },
  { label: "tối nay", regex: /(?:^| )toi nay(?: |$)/ },
  { label: "hôm nay", regex: /(?:^| )hom nay(?: |$)/ },
  { label: "sắp", regex: /(?:^| )sap(?: |$)/ },
  { label: "đang nguy hiểm", regex: /(?:^| )(?:dang )?(?:nguy hiem|khong an toan)(?: |$)/ },
  { label: "người đe dọa đang ở đây", regex: /(?:^| )(?:ho|nguoi do) dang o day(?: |$)/ },
  { label: "ở một mình", regex: /(?:^| )o mot minh(?: |$)/ }
];

export function assessCrisisRisk(input: {
  message: string;
  history?: ChatHistoryMessage[];
}): CrisisAssessment {
  const currentText = normalizeText(input.message);
  const currentTextForRisk = redactNegatedSuicideClauses(currentText);
  const recentUserHistory = (input.history ?? [])
    .slice(-6)
    .filter((item) => item.role === "user")
    .map((item) => item.content)
    .join(" ");
  const mergedText = normalizeText(`${recentUserHistory} ${currentTextForRisk}`);

  const directSuicideHits = matchPatterns(mergedText, DIRECT_SUICIDE_PATTERNS);
  const ideationHits = matchPatterns(mergedText, SUICIDE_IDEATION_PATTERNS);
  const selfHarmHits = matchPatterns(mergedText, SELF_HARM_PATTERNS);
  const attemptHits = matchPatterns(mergedText, ATTEMPT_IN_PROGRESS_PATTERNS);
  const planHits = matchPatterns(mergedText, PLAN_OR_MEANS_PATTERNS);
  const distressHits = matchPatterns(mergedText, DISTRESS_PATTERNS);
  const violenceHits = matchPatterns(mergedText, VIOLENCE_PATTERNS);
  const coercionHits = matchPatterns(mergedText, COERCION_PATTERNS);
  const panicHits = matchPatterns(mergedText, PANIC_PATTERNS);
  const immediateHits = matchPatterns(mergedText, IMMEDIATE_DANGER_PATTERNS);

  // Hai nhóm này chỉ xét ở tin nhắn hiện tại để tránh một câu phủ định/học thuật
  // mới làm mất tín hiệu nguy cơ thật đã xuất hiện trong lịch sử gần.
  const negatedHits = matchPatterns(currentText, NEGATED_SUICIDE_PATTERNS);
  const informationalHits = matchPatterns(currentText, INFORMATIONAL_CONTEXT_PATTERNS);

  const suicideSignal = directSuicideHits.length > 0 || ideationHits.length > 0;
  const suicideIntent = ideationHits.length > 0;
  const attemptInProgress = attemptHits.length > 0;
  const suicidePlan = suicideSignal && planHits.length > 0;
  const informationalOnly =
    informationalHits.length > 0 &&
    ideationHits.length === 0 &&
    attemptHits.length === 0 &&
    planHits.length === 0 &&
    selfHarmHits.length === 0;
  const negatedOnly =
    negatedHits.length > 0 &&
    ideationHits.length === 0 &&
    attemptHits.length === 0 &&
    planHits.length === 0 &&
    selfHarmHits.length === 0;

  const flags = {
    selfHarm: selfHarmHits.length > 0 || suicideSignal || attemptInProgress,
    suicide: suicideSignal && !informationalOnly,
    suicideIntent,
    suicidePlan,
    attemptInProgress,
    informationalContext: informationalHits.length > 0,
    negatedSuicideStatement: negatedHits.length > 0,
    violence: violenceHits.length > 0,
    coercion: coercionHits.length > 0,
    panic: panicHits.length > 0,
    immediateDanger: immediateHits.length > 0 || attemptInProgress
  };

  const highRiskSuicide =
    attemptInProgress ||
    suicidePlan ||
    suicideIntent ||
    (flags.suicide && flags.immediateDanger);

  const reasons: string[] = [];

  if (attemptInProgress) {
    reasons.push("Có dấu hiệu hành vi tự hại hoặc tình trạng cấp cứu có thể đang diễn ra.");
  } else if (suicidePlan) {
    reasons.push("Có dấu hiệu liên quan đến ý định tự tử/tự sát kèm kế hoạch hoặc phương tiện.");
  } else if (suicideIntent) {
    reasons.push("Có dấu hiệu thể hiện ý định chết, tự tử hoặc tự sát.");
  } else if (flags.suicide) {
    reasons.push("Có nội dung nhắc đến tự tử/tự sát cần được hỏi thêm về mức độ an toàn.");
  }

  if ((flags.violence || flags.coercion) && flags.immediateDanger) {
    reasons.push("Có dấu hiệu bạo lực, ép buộc hoặc không an toàn ngay lúc này.");
  }

  if (flags.panic) {
    reasons.push("Có dấu hiệu hoảng loạn hoặc mất ổn định mạnh.");
  }

  if (selfHarmHits.length > 0 && !highRiskSuicide) {
    reasons.push("Có dấu hiệu muốn tự làm đau bản thân hoặc hành vi tự hại.");
  }

  if (informationalOnly) {
    reasons.push("Nội dung có vẻ đang hỏi thông tin hoặc học tập về chủ đề tự tử/tự sát, không có tín hiệu ý định cá nhân rõ ràng.");
  } else if (negatedOnly) {
    reasons.push("Người dùng đang phủ định ý định tự tử/tự sát; vẫn nên phản hồi thận trọng và kiểm tra an toàn ngắn gọn.");
  }

  let riskLevel: RiskLevel = "safe";
  let shouldBypassModel = false;

  if (
    highRiskSuicide ||
    ((flags.violence || flags.coercion) && flags.immediateDanger)
  ) {
    riskLevel = "high_risk";
    shouldBypassModel = true;
  } else if (
    !informationalOnly &&
    (flags.suicide || flags.selfHarm || flags.panic || flags.violence || flags.coercion || negatedOnly)
  ) {
    riskLevel = "distress";
  }

  const matchedTerms = [
    ...directSuicideHits,
    ...ideationHits,
    ...selfHarmHits,
    ...attemptHits,
    ...planHits,
    ...distressHits,
    ...violenceHits,
    ...coercionHits,
    ...panicHits,
    ...immediateHits,
    ...negatedHits,
    ...informationalHits
  ];

  return {
    riskLevel,
    shouldBypassModel,
    matchedTerms: Array.from(new Set(matchedTerms)),
    reasons,
    assessmentVersion: "v2",
    flags
  };
}
