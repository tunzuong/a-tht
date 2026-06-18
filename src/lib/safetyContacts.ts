export type EmergencyContact = {
  number: "111" | "113" | "114" | "115";
  label: string;
  shortLabel: string;
  description: string;
  priority: "child" | "security" | "rescue" | "medical";
};

export const EMERGENCY_CONTACTS: EmergencyContact[] = [
  {
    number: "111",
    label: "Tổng đài Quốc gia bảo vệ trẻ em",
    shortLabel: "Bảo vệ trẻ em",
    description: "Tư vấn tâm lý và hỗ trợ khẩn cấp cho trẻ em, hoạt động 24/7.",
    priority: "child"
  },
  {
    number: "113",
    label: "Công an",
    shortLabel: "Công an",
    description: "Gọi khi có nguy hiểm trực tiếp, bạo lực, đe dọa hoặc cần lực lượng công an hỗ trợ.",
    priority: "security"
  },
  {
    number: "114",
    label: "Cứu hỏa và cứu nạn, cứu hộ",
    shortLabel: "Cứu nạn",
    description: "Gọi khi có cháy, mắc kẹt hoặc tình huống cần cứu nạn, cứu hộ.",
    priority: "rescue"
  },
  {
    number: "115",
    label: "Cấp cứu y tế",
    shortLabel: "Cấp cứu y tế",
    description: "Gọi khi có thương tích, chảy máu, ngộ độc, quá liều hoặc cần cấp cứu y tế ngay.",
    priority: "medical"
  }
];

export function emergencyContactSummary(): string {
  return EMERGENCY_CONTACTS.map(
    (contact) => `${contact.number} – ${contact.shortLabel}: ${contact.description}`
  ).join("\n");
}
