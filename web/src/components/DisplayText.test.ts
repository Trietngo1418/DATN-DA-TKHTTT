import { isValidElement, type ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { splitCurrency } from "./DisplayText";

type SpanProps = { className: string; children: string };

describe("splitCurrency", () => {
  it("ký hiệu tiền sau chữ số nằm trong span normal-case", () => {
    const parts = splitCurrency("Mở khóa từ 500đ");
    expect(parts[0]).toBe("Mở khóa từ 500");
    const span = parts[1] as ReactElement<SpanProps>;
    expect(isValidElement(span)).toBe(true);
    expect(span.props.className).toBe("normal-case");
    expect(span.props.children).toBe("đ");
    expect(parts[2]).toBe("");
  });

  it("chữ đ trong từ không bị tách, nhiều số tiền thì tách từng chỗ", () => {
    expect(splitCurrency("Đội xe đang đỗ")).toEqual(["Đội xe đang đỗ"]);
    const parts = splitCurrency("2.000đ mở khóa + 500đ");
    expect(parts.filter(isValidElement)).toHaveLength(2);
  });
});
