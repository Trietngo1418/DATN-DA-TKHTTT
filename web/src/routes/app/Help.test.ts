import { matchRoutes } from "react-router";
import { describe, expect, it } from "vitest";
import { HELP_LINK_TEXT } from "@/copy/help";
import { routes } from "@/router";
import { RENTER_PATHS } from "./menu";

describe("màn Trợ giúp (chatbot)", () => {
  it("mục Trợ giúp của menu mở màn chatbot, không còn trạng thái rỗng", () => {
    const last = matchRoutes(routes, RENTER_PATHS.help)?.at(-1)?.route;
    expect(last?.path).toBe("/app/tro-giup");
    expect(last?.loader).toBeTypeOf("function");
  });

  it("mỗi lối mở màn của câu trả lời có chữ riêng", () => {
    expect(Object.keys(HELP_LINK_TEXT).sort()).toEqual(
      ["damage_report", "map", "tariffs", "trips", "wallet"].sort(),
    );
  });
});
