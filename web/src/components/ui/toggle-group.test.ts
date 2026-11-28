import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { ToggleGroupSingle } from "./toggle-group";

describe("ToggleGroupSingle", () => {
  it("bấm lại mục đang chọn (giá trị rỗng) không bỏ chọn; chọn mục khác thì báo lên", () => {
    const spy = vi.fn();
    const el = ToggleGroupSingle({ value: "a", onValueChange: spy }) as ReactElement<{
      onValueChange: (v: string) => void;
      type: string;
    }>;
    expect(el.props.type).toBe("single");
    el.props.onValueChange("");
    expect(spy).not.toHaveBeenCalled();
    el.props.onValueChange("b");
    expect(spy).toHaveBeenCalledWith("b");
  });
});
