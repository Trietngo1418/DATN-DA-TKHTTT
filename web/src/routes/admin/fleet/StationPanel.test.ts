import { describe, expect, it } from "vitest";
import type { components } from "@/api/schema";
import { nextSlot } from "./StationPanel";

type Slot = components["schemas"]["ForecastSlotOut"];

const slot = (start: string, end: string): Slot =>
  ({
    slot_start: start,
    slot_end: end,
    predicted_rentals: 3,
    suggestion: "keep",
    suggestion_label: "Giữ",
  }) as Slot;

describe("nextSlot", () => {
  const slots = [
    slot("2026-12-14T07:00:00+07:00", "2026-12-14T08:00:00+07:00"),
    slot("2026-12-14T08:00:00+07:00", "2026-12-14T09:00:00+07:00"),
  ];

  it("bỏ khung đang chạy, lấy khung chưa bắt đầu", () => {
    expect(nextSlot(slots, Date.parse("2026-12-14T07:30:00+07:00"))).toBe(slots[1]);
  });

  it("trước giờ mở khung đầu thì lấy khung đầu", () => {
    expect(nextSlot(slots, Date.parse("2026-12-14T06:59:00+07:00"))).toBe(slots[0]);
  });

  it("trả null khi mọi khung đã bắt đầu", () => {
    expect(nextSlot(slots, Date.parse("2026-12-14T08:00:00+07:00"))).toBeNull();
  });
});
