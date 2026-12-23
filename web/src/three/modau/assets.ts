// Tải mô hình trang mở đầu theo chương (story 14.11). Danh sách ở `three/landing/chapter-assets.json`, cùng tệp
// `tools/models/src/verify.ts` đọc để kiểm ngân sách: chương 0 là lượt tải đầu (tối đa 4 MiB), các chương sau
// tải nền khi máy còn ở chương trước, chương nặng (sa bàn) tải nền sớm hơn theo `preloadFrom`.
import { useEffect, useState } from "react";
import { loadModel } from "@/three/models";
import manifest from "../landing/chapter-assets.json";

import { CHAPTER_IDS, type ChapterId } from "./chapterIds";

export { CHAPTER_IDS, type ChapterId } from "./chapterIds";

export const CHAPTERS: readonly { id: string; preloadFrom?: number; models: readonly string[] }[] =
  manifest.chapters;

export const modelUrl = (file: string): string => `/models/${file}`;

/** Chỉ số chương theo mã (`/#<mã chương>`); mã lạ thì về chương 0. */
export function chapterIndex(id: string | null | undefined): number {
  const i = CHAPTER_IDS.indexOf(id as ChapterId);
  return Math.max(0, i);
}

/** Mọi mô hình cần để vẽ chương `i` (gồm mô hình của các chương trước). */
export function modelsThrough(i: number): string[] {
  return CHAPTERS.slice(0, i + 1).flatMap((c) => c.models);
}

/** Chương đầu tiên có mô hình `file`; không có thì −1. */
export function chapterOf(file: string): number {
  return CHAPTERS.findIndex((c) => c.models.includes(file));
}

/**
 * Tải mô hình của chương `i` (các chương trước dùng lại bộ nhớ đệm của loadModel). Mô hình tải hỏng thì ghi lỗi và
 * bỏ qua: chương vẫn vẽ phần còn lại thay vì treo trang. Trả về danh sách tệp hỏng.
 */
export async function loadChapter(i: number): Promise<string[]> {
  const files = modelsThrough(i);
  const res = await Promise.allSettled(files.map((f) => loadModel(modelUrl(f))));
  const failed = files.filter((_, k) => res[k].status === "rejected");
  for (const f of failed) console.error(`Không tải được ${f}`);
  return failed;
}

/** Số chương tải nền trước máy quay. */
export const PREFETCH = 2;

/** Chương xa nhất cần tải khi máy ở chương `current`: `PREFETCH` chương kế tiếp, cộng chương nặng có `preloadFrom`. */
export function loadTarget(current: number): number {
  let last = Math.min(CHAPTERS.length - 1, current + PREFETCH);
  CHAPTERS.forEach((c, j) => {
    if (c.preloadFrom !== undefined && current >= c.preloadFrom) last = Math.max(last, j);
  });
  return last;
}

/**
 * Tải chương đang xem trước, rồi lần lượt tải nền `PREFETCH` chương kế tiếp (từng chương một để không tranh băng
 * thông với chương đang cần). `ready`: chỉ số chương cao nhất đã tải xong liền mạch từ chương 0, −1 là chưa có gì.
 * `broken`: mô hình chương 0 tải hỏng (cảnh chỉ còn cánh đồng trống, trang nên lùi về bản tĩnh). `current` null là
 * tạm chưa tải (bản đồ chương 7 đang phủ kín, chưa ai cần cảnh 3D).
 */
export function useChapterLoading(current: number | null): { ready: number; broken: boolean } {
  const [ready, setReady] = useState(-1);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    if (current === null) return;
    let alive = true;
    (async () => {
      const last = loadTarget(current);
      for (let i = 0; i <= last; i++) {
        const failed = await loadChapter(i);
        if (!alive) return;
        if (i === 0 && failed.length) {
          setBroken(true);
          return;
        }
        setReady((r) => Math.max(r, i));
      }
    })();
    return () => {
      alive = false;
    };
  }, [current]);
  return { ready, broken };
}

/** Cao độ mặt nước rạch (m). */
export const WATER_Y = -0.85;
