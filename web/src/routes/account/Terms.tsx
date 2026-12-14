// Màn Điều khoản (MĐ-07): nội dung tạm có ghi chú minh họa và lối quay lại màn đăng ký.
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { TERMS_TEXT as T } from "@/copy/account";
import { AccountLayout } from "./AccountLayout";

export default function Terms() {
  return (
    <AccountLayout
      documentTitle={T.documentTitle}
      headline={T.headline}
      lede={<p className="m-0 font-mono text-label-mono uppercase text-ink-tertiary">{T.note}</p>}
    >
      <ol className="m-0 flex list-decimal flex-col gap-3 pl-5 text-body-md text-ink marker:font-mono marker:text-ink-tertiary">
        {T.clauses.map((c) => (
          <li key={c} className="pl-1 text-pretty">
            {c}
          </li>
        ))}
      </ol>
      <Button asChild variant="ghost" className="mt-8 w-full">
        <Link to="/app/dang-ky">{T.back}</Link>
      </Button>
    </AccountLayout>
  );
}
