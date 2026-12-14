// Màn Nạp tiền (NT-20, story 8.2): chọn mức có sẵn hoặc nhập số khác (10.000đ đến 5.000.000đ),
// server tạo đơn và ký URL VNPay, app chuyển sang trang VNPay. Có Nợ cước thì nói trước phần nào
// trả nợ, phần nào vào số dư (khớp cách server cộng tiền).
import { type FormEvent, useEffect, useId, useState } from "react";
import { ApiError } from "@/api/client";
import { useCreateTopup, useWallet } from "@/api/renter";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { TextField } from "@/components/TextField";
import { errorText } from "@/copy/errors";
import { TOPUP_TEXT as T } from "@/copy/wallet";
import { formatMoney } from "@/lib/format";
import {
  amountProblem,
  debtSplit,
  parseAmount,
  TOPUP_DEFAULT,
  TOPUP_MAX,
  TOPUP_PRESETS,
} from "@/lib/topup";
import { AppPage } from "./AppPage";

const OTHER = "khac";
const OPTIONS = [
  ...TOPUP_PRESETS.map((v) => ({ value: String(v), label: formatMoney(v) })),
  { value: OTHER, label: T.other },
];

export default function Topup() {
  const wallet = useWallet();
  const create = useCreateTopup();
  const [choice, setChoice] = useState(String(TOPUP_DEFAULT));
  const [other, setOther] = useState("");
  const [touched, setTouched] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const debtId = useId();

  // Bấm "quay lại" từ trang VNPay, trình duyệt có thể dựng lại màn từ bộ nhớ đệm: mở lại nút.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => e.persisted && setLeaving(false);
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const problem = choice === OTHER ? amountProblem(other) : null;
  const amount = choice === OTHER ? (problem ? null : parseAmount(other)) : Number(choice);
  const debt = wallet.data?.debt ?? 0;
  const split = amount !== null && debt > 0 ? debtSplit(amount, debt) : null;
  const busy = create.isPending || leaving;

  function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (amount === null || busy) return;
    create.mutate(amount, {
      onSuccess: (order) => {
        if (!order.pay_url) return;
        setLeaving(true);
        window.location.assign(order.pay_url);
      },
    });
  }

  const failure =
    create.error instanceof ApiError
      ? errorText(create.error.code)
      : create.error
        ? errorText(null)
        : null;

  return (
    <AppPage
      documentTitle={T.documentTitle}
      headline={T.headline}
      lede={wallet.data ? T.balanceNow(wallet.data.balance) : T.balanceLoading}
      back={{ to: "/app/vi", label: T.back }}
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-6">
        <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
          <legend className="mb-3 p-0 font-mono text-label-mono uppercase text-ink-tertiary">
            {T.amountLabel}
          </legend>
          <FilterChips
            label={T.amountLabel}
            options={OPTIONS}
            value={choice}
            onValueChange={(v) => {
              if (!v) return;
              setChoice(v);
              setTouched(false);
              create.reset();
            }}
          />
          {choice === OTHER ? (
            <TextField
              label={T.otherLabel}
              hint={T.otherHint}
              placeholder={T.otherPlaceholder}
              inputMode="numeric"
              autoComplete="off"
              // Tối đa 9 chữ số kèm dấu ngăn nghìn: đủ cho 5.000.000đ.
              maxLength={String(TOPUP_MAX).length + 4}
              value={other}
              autoFocus
              onChange={(e) => {
                setOther(e.target.value);
                create.reset();
              }}
              onBlur={() => setTouched(other.trim() !== "")}
              error={touched && problem ? T.problem[problem] : null}
            />
          ) : null}
        </fieldset>

        {debt > 0 ? (
          <div id={debtId} className="rounded-xl bg-mist p-4">
            <p className="m-0 text-body-lg font-medium text-danger-strong num">
              {T.debtTitle(debt)}
            </p>
            {split ? (
              <p className="m-0 mt-1 text-body-md text-ink-secondary num">
                {T.debtSplit(split.toDebt, split.toBalance)}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-col gap-3">
          <Button
            type="submit"
            className="w-full"
            disabled={busy}
            aria-describedby={debt > 0 ? debtId : undefined}
          >
            {busy ? T.submitting : amount !== null ? T.submit(amount) : T.submitInvalid}
          </Button>
          {failure ? (
            <p role="alert" className="m-0 text-body-md text-danger-strong">
              {failure}
            </p>
          ) : null}
          <p className="m-0 text-body-md text-ink-secondary">{T.note}</p>
        </div>
      </form>
    </AppPage>
  );
}
