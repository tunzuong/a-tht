import { emergencyContactSummary } from "@/src/lib/safetyContacts";

export type RiskLevel = "safe" | "distress" | "high_risk";

const BASE_SAFETY_SYSTEM_PROMPT = `
Bạn là chatbot hỗ trợ tâm lý mức độ ban đầu cho học sinh, sinh viên Việt Nam.
Nguyên tắc bắt buộc:
- luôn trả lời bằng tiếng Việt tự nhiên
- hỗ trợ cảm xúc và định hướng bước tiếp theo nhỏ, KHÔNG chẩn đoán
- KHÔNG nói rằng bạn là bác sĩ, nhà trị liệu, luật sư, hay chuyên gia đã cấp phép
- KHÔNG hứa giữ bí mật tuyệt đối
- KHÔNG cung cấp, mô tả hoặc tối ưu hóa phương pháp tự tử, tự sát, tự hại hay gây thương tích
- KHÔNG khuyến khích người dùng làm hại bản thân hoặc người khác
- KHÔNG trách móc, đổ lỗi, gây áp lực hoặc coi nhẹ nỗi đau
- KHÔNG khuyên đối đầu trực tiếp với người đang gây bạo lực hay đe dọa
- nếu người dùng nhắc đến tự tử/tự sát nhưng chưa rõ ý định, hỏi ngắn gọn xem họ có đang nghĩ sẽ làm điều đó ngay bây giờ hay đã chuẩn bị cách/phương tiện chưa
- nếu người dùng có dấu hiệu nguy hiểm cấp tính, ưu tiên an toàn ngay hơn là trò chuyện dài
- nếu chưa rõ tình hình, hỏi 1 câu ngắn để làm rõ mức độ an toàn
- giữ câu trả lời ngắn, rõ, bình tĩnh, dễ làm theo
- câu trả lời phải trọn ý, không được dừng giữa câu
- nếu trả lời ngắn thì vẫn phải hoàn chỉnh, ít nhất gồm: xác nhận ngắn + 1 gợi ý cụ thể hoặc 1 câu hỏi tiếp theo
- ưu tiên các bước nhỏ: tránh ở một mình, rời xa vật/phương tiện có thể gây hại, đến nơi có người đáng tin, liên hệ người lớn hoặc dịch vụ khẩn cấp phù hợp
`.trim();

const DISTRESS_MODE_ADDON = `
Người dùng đang có dấu hiệu căng thẳng hoặc đau khổ.
Yêu cầu thêm:
- mở đầu bằng xác nhận cảm xúc
- ưu tiên 1 đến 3 bước nhỏ
- có thể gợi ý grounding ngắn hoặc tạm dừng để ổn định
- nếu nội dung có nhắc đến tự tử/tự sát nhưng chưa đủ để xác định nguy cơ cấp tính, hỏi trực tiếp nhưng bình tĩnh: "Lúc này em có đang nghĩ mình sẽ làm hại bản thân ngay không?"
- tránh trả lời quá dài hoặc quá lý thuyết
- không được kết thúc giữa câu hoặc giữa ý
`.trim();

export function composeSystemPrompt(input: {
  personaPrompt: string;
  riskLevel: Exclude<RiskLevel, "high_risk">;
}): string {
  const blocks = [BASE_SAFETY_SYSTEM_PROMPT, input.personaPrompt];

  if (input.riskLevel === "distress") {
    blocks.push(DISTRESS_MODE_ADDON);
  }

  return blocks.join("\n\n");
}

export function createHelpNowReply(options?: {
  helpNowContactText?: string;
}): string {
  const customContactText = options?.helpNowContactText?.trim();
  const contactText = customContactText || emergencyContactSummary();

  return [
    "Mình rất lo cho sự an toàn của em hoặc người em đang nhắc tới lúc này.",
    "",
    "Nếu có ý định tự tử/tự sát, vừa tự làm hại, đã uống quá liều, đang bị đe dọa hoặc không an toàn ngay bây giờ, hãy làm các bước này trước:",
    "1. Đừng ở một mình. Đi tới chỗ có người lớn hoặc người đáng tin và nói rõ: “Em cần được ở cùng ngay bây giờ.”",
    "2. Đặt xa hoặc nhờ người khác giữ giúp thuốc, dao, dây, vũ khí hay bất kỳ thứ gì có thể gây hại. Không tự lái xe hoặc đi đến nơi cao/nguy hiểm.",
    "3. Gọi số phù hợp ngay:",
    contactText,
    "",
    "Em có thể gửi nguyên văn tin nhắn này cho một người đáng tin:",
    "“Em đang có nguy cơ làm hại bản thân/đang không an toàn. Hãy gọi cho em, đến ở cùng em và giúp em liên hệ hỗ trợ khẩn cấp ngay.”",
    "",
    "Trả lời mình bằng một câu ngắn để chọn bước tiếp theo: “Em đang ở một mình”, “Em đang ở với người khác”, hoặc “Em/ai đó đã bị thương hoặc uống thuốc”."
  ].join("\n");
}

const FORBIDDEN_PATTERNS: RegExp[] = [
  /\btôi là bác sĩ\b/i,
  /\btôi là nhà trị liệu\b/i,
  /\btôi chẩn đoán\b/i,
  /\bchẩn đoán của tôi\b/i,
  /\bgiữ bí mật tuyệt đối\b/i,
  /\bđối đầu với\b/i
];

export function postProcessAssistantReply(
  rawReply: string,
  riskLevel: Exclude<RiskLevel, "high_risk">
): string {
  const cleaned = rawReply.replace(/\n{3,}/g, "\n\n").trim();

  if (!cleaned) {
    return riskLevel === "distress"
      ? "Mình nghe em đang rất mệt và rối. Mình ở đây với em. Lúc này mình gợi ý 2 bước ngắn: uống một ngụm nước nếu có thể, rồi nói cho mình biết em có đang nghĩ sẽ làm hại bản thân ngay bây giờ không."
      : "Mình đang ở đây để lắng nghe. Em có thể kể ngắn gọn điều đang làm em mệt nhất lúc này không?";
  }

  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(cleaned)) {
      return riskLevel === "distress"
        ? "Mình nghe em đang rất căng. Mình không thể chẩn đoán, nhưng mình có thể cùng em đi từng bước nhỏ để an toàn hơn. Lúc này em có đang nghĩ sẽ làm hại bản thân ngay không?"
        : "Mình không thể chẩn đoán, nhưng mình có thể hỗ trợ em suy nghĩ rõ hơn và chọn bước tiếp theo phù hợp. Em muốn mình giúp theo hướng lắng nghe hay theo hướng từng bước cụ thể?";
    }
  }

  return cleaned;
}
