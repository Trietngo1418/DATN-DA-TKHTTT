// Màn Điều khoản (MĐ-07): nội dung tạm có ghi chú bản dùng thử và nút "Quay lại". Mở từ đăng ký
// thì lùi về đăng ký (giữ email đã gõ); mở thẳng bằng link thì về màn đăng ký.
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/Button";
import { TERMS_TEXT as T } from "@/copy/account";
import { AccountLayout } from "./AccountLayout";

export default function Terms() {
  const navigate = useNavigate();
  // Có trang trước trong lịch sử của app (đi từ đăng ký hay menu) thì lùi lại đúng chỗ đó.
  const canGoBack = (window.history.state?.idx ?? 0) > 0;
  return (
    <AccountLayout
      documentTitle={T.documentTitle}
      headline={T.headline}
      lede={<p className="m-0 text-body-sm text-ink-secondary">{T.note}</p>}
    >
      <ol className="m-0 flex list-decimal flex-col gap-3 pl-5 text-body-md text-ink marker:text-ink-tertiary">
        {T.clauses.map((c) => (
          <li key={c} className="pl-1 text-pretty">
            {c}
          </li>
        ))}
      </ol>
      {/* Bộ theo dõi vị trí điện thoại lúc chụp ảnh trả xe: giấy phép buộc ghi tên và dẫn tới bản đầy đủ. */}
      <a
        href="/xr8/LICENSE.txt"
        target="_blank"
        rel="noreferrer"
        className="mt-6 inline-flex min-h-11 items-center text-body-sm text-ink-secondary hover:underline focus-visible:underline"
      >
        {T.tracker}
      </a>
      {canGoBack ? (
        <Button variant="ghost" className="mt-8 w-full" onClick={() => navigate(-1)}>
          {T.back}
        </Button>
      ) : (
        <Button asChild variant="ghost" className="mt-8 w-full">
          <Link to="/app/dang-ky">{T.back}</Link>
        </Button>
      )}
    </AccountLayout>
  );
}
