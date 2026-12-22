// Câu của một việc với cụm tình trạng mang nhãn màu: "[Đang sửa] phanh", "Pin còn [14%]", "Chưa trả sau
// [16 giờ]". Dùng ở Việc cần làm và Danh sách xe để cùng một chuyện luôn cùng màu.
import { StateTag } from "@/components/StateTag";
import type { JobText } from "./jobData";

export function JobSay({
  t,
  size,
}: {
  t: Pick<JobText, "what" | "hot" | "tag">;
  size: "sm" | "lg";
}) {
  const at = t.tag ? t.what.indexOf(t.tag.text) : -1;
  return (
    <>
      {t.tag && at >= 0 ? (
        <>
          {t.what.slice(0, at)}
          <StateTag tone={t.tag.tone} size={size}>
            {t.tag.text}
          </StateTag>
          {t.what.slice(at + t.tag.text.length)}
        </>
      ) : (
        t.what
      )}
      {t.what && t.hot ? " " : null}
      {t.hot ? (
        <StateTag tone="urgent" size={size}>
          {t.hot}
        </StateTag>
      ) : null}
    </>
  );
}
