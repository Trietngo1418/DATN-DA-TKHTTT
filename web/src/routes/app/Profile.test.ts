// Màn Hồ sơ khi guard cho mở lúc mất mạng mà chưa có phiên trong cache (C3, audit 21/12):
// phải hiện lỗi tải kèm Thử lại, không để thẻ trắng.
import { describe, expect, it } from "vitest";
import type { ProfileOut } from "@/api/account";
import { profileView } from "./Profile";

const user = { email: "lan@st.ueh.edu.vn", role: "renter" } as ProfileOut;

describe("profileView", () => {
  it("mất mạng, chưa có phiên: báo lỗi tải", () => {
    expect(profileView({ data: undefined, isPending: false, isError: true })).toBe("error");
  });
  it("mất mạng nhưng còn phiên cũ trong cache: vẫn hiện form", () => {
    expect(profileView({ data: user, isPending: false, isError: true })).toBe("form");
  });
  it("đang tải: khung xương", () => {
    expect(profileView({ data: undefined, isPending: true, isError: false })).toBe("loading");
  });
  it("có phiên: form", () => {
    expect(profileView({ data: user, isPending: false, isError: false })).toBe("form");
  });
});
