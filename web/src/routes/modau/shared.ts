// Phần dùng chung của bản điện ảnh (Film.tsx) và bản tĩnh (Static.tsx) của trang mở đầu mới: số, giá từ API công
// khai và nhảy tới một mục của phần cuộn thường. Không kéo theo gói 3D.
import { useMemo } from "react";
import { usePublicMap, usePublicRules, usePublicTariffs } from "@/api/queries";
import { pricesFor, studentPrices } from "@/map/publicData";
import { modauNumbers } from "./numbers";

/** Số, giá từ API công khai cho cả hai bản (thiếu nguồn nào thì giữ số mẫu của nguồn đó). */
export function usePublicNumbers() {
  const map = usePublicMap();
  const tariffs = usePublicTariffs();
  const rules = usePublicRules();
  const numbers = useMemo(
    () => modauNumbers(map.data, tariffs.data?.items, rules.data),
    [map.data, tariffs.data, rules.data],
  );
  const student = useMemo(() => studentPrices(tariffs.data?.items ?? []), [tariffs.data]);
  const staff = useMemo(() => pricesFor(tariffs.data?.items ?? [], "staff"), [tariffs.data]);
  return { map, tariffs, numbers, student, staff };
}

/** Đi tới một mục của phần cuộn thường (bảng giá, câu hỏi), nhảy thẳng không cuộn mượt. */
export function scrollToSection(id: string) {
  // Bảng giá là mục đầu của phần cuộn thường: đưa cả khối lên đầu (cuộn theo mục thì lộ một dải bản đồ phía trên).
  if (id === "bang-gia") {
    const box = document.getElementById(id)?.closest<HTMLElement>(".md-after");
    if (box) return box.scrollIntoView({ behavior: "instant", block: "start" });
  }
  document.getElementById(id)?.scrollIntoView({ behavior: "instant", block: "start" });
}
