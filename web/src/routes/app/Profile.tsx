// Màn Hồ sơ cá nhân (NT-26): Người thuê sửa họ tên, số điện thoại; email và loại tài khoản chỉ
// xem. Nút lưu chỉ hiện khi có thay đổi; trên điện thoại nó dính đáy màn, trên laptop nằm cuối thẻ,
// nên các dòng phía trên không bị đẩy xuống. Lối sang Đổi mật khẩu là dòng điều hướng có dấu ›.
// Lưu xong cache phiên nhận hồ sơ mới (menu đổi tên ngay). Mở màn lúc mất mạng mà chưa có phiên
// trong cache thì hiện câu lỗi tải kèm nút Thử lại, không để thẻ trắng.
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { type ProfileOut, useSession, useUpdateProfile } from "@/api/account";
import { ApiError } from "@/api/client";
import { useMyDrivingScore } from "@/api/trips";
import { Button } from "@/components/Button";
import { LoadError, SkeletonBar } from "@/components/LoadState";
import { NavRow } from "@/components/NavRow";
import { TextField } from "@/components/TextField";
import { RENTER_KIND_TEXT, PROFILE_TEXT as T } from "@/copy/account";
import { errorText } from "@/copy/errors";
import { DRIVING_TEXT } from "@/copy/trip";
import { formatAverage } from "@/lib/driving";
import { cn } from "@/lib/utils";
import { FormAlert, FormNote } from "@/routes/account/AccountLayout";
import { AppPage, useAccountBack } from "./AppPage";
import { TABS_BOTTOM } from "./RenterTabs";

function ProfileForm({ user }: { user: ProfileOut }) {
  const update = useUpdateProfile(useQueryClient());
  const score = useMyDrivingScore(user.role === "renter").data;
  const [fullName, setFullName] = useState(user.full_name ?? "");
  const [phone, setPhone] = useState(user.phone ?? "");

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    update.mutate(
      { full_name: fullName.trim() || null, phone: phone.trim() || null },
      {
        onSuccess: (saved) => {
          setFullName(saved.full_name ?? "");
          setPhone(saved.phone ?? "");
        },
      },
    );
  }

  const dirty =
    fullName.trim() !== (user.full_name ?? "").trim() || phone.trim() !== (user.phone ?? "").trim();
  const code = update.error instanceof ApiError ? update.error.code : null;
  const fieldCode = code === "PHONE_INVALID" || code === "NAME_TOO_LONG" ? code : null;

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
      <dl className="m-0 grid gap-4 border-line border-b pb-5">
        <div>
          <dt className="text-body-md text-ink-secondary">{T.email}</dt>
          <dd className="m-0 break-all text-body-lg text-ink">{user.email}</dd>
        </div>
        {user.renter_kind ? (
          <div>
            <dt className="text-body-md text-ink-secondary">{T.kind}</dt>
            <dd className="m-0 text-body-lg text-ink">{RENTER_KIND_TEXT[user.renter_kind]}</dd>
          </div>
        ) : null}
        {score && score.average != null ? (
          <div>
            <dt className="text-body-md text-ink-secondary">{DRIVING_TEXT.average}</dt>
            <dd className="m-0 text-body-lg text-ink num">
              {formatAverage(score.average)}
              {DRIVING_TEXT.outOf}
              <span className="text-body-md text-ink-secondary">
                {" · "}
                {DRIVING_TEXT.averageOf(score.trips.length)}
              </span>
            </dd>
          </div>
        ) : null}
      </dl>
      <TextField
        label={T.fullName}
        autoComplete="name"
        maxLength={100}
        value={fullName}
        onChange={(e) => {
          setFullName(e.target.value);
          update.reset();
        }}
        error={code === "NAME_TOO_LONG" ? errorText(code) : null}
      />
      <TextField
        label={T.phone}
        hint={T.phoneHint}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        maxLength={20}
        value={phone}
        onChange={(e) => {
          setPhone(e.target.value);
          update.reset();
        }}
        error={code === "PHONE_INVALID" ? errorText(code) : null}
      />
      {update.error && !fieldCode ? <FormAlert>{errorText(code)}</FormAlert> : null}
      {update.isSuccess && !dirty ? <FormNote>{T.saved}</FormNote> : null}
      <ul className="m-0 mt-1 border-line border-t p-0">
        <NavRow to="/app/doi-mat-khau">{T.changePassword}</NavRow>
      </ul>
      {dirty || update.isPending ? (
        <>
          {/* Chừa chỗ cho thanh nút dính đáy để dòng cuối không bị che. */}
          <div aria-hidden className="h-16 md:hidden" />
          <div
            className={cn(
              "fixed inset-x-0 z-20 border-line border-t bg-card px-gutter-mobile pt-3 pb-3 md:static md:z-auto md:border-0 md:bg-transparent md:p-0",
              TABS_BOTTOM,
            )}
          >
            <Button type="submit" disabled={update.isPending} className="w-full">
              {update.isPending ? T.saving : T.save}
            </Button>
          </div>
        </>
      ) : null}
    </form>
  );
}

export type ProfileView = "form" | "loading" | "error" | "none";

/** Màn Hồ sơ hiện gì theo phiên. Có hồ sơ (kể cả bản cũ trong cache khi lỗi) thì hiện form. */
export function profileView(s: {
  data: ProfileOut | null | undefined;
  isPending: boolean;
  isError: boolean;
}): ProfileView {
  if (s.data) return "form";
  if (s.isError) return "error";
  if (s.isPending) return "loading";
  return "none";
}

/** Khung xương đúng hình phần đầu form (ba dòng chỉ xem, hai ô) để bố cục không nhảy. */
function ProfileSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-5">
      <div className="grid gap-4 border-line border-b pb-5">
        {[0, 1].map((i) => (
          <span key={i} className="flex flex-col gap-2">
            <SkeletonBar className="w-1/4" />
            <SkeletonBar className="h-4 w-3/5" />
          </span>
        ))}
      </div>
      {[0, 1].map((i) => (
        <span key={i} className="flex flex-col gap-2">
          <SkeletonBar className="w-1/4" />
          <SkeletonBar className="h-12 w-full rounded-sm" />
        </span>
      ))}
    </div>
  );
}

export default function Profile() {
  const back = useAccountBack();
  const session = useSession();
  const view = profileView(session);
  return (
    <AppPage documentTitle={T.documentTitle} headline={T.headline} back={back}>
      {view === "form" && session.data ? <ProfileForm user={session.data} /> : null}
      {view === "loading" ? <ProfileSkeleton /> : null}
      {view === "error" ? <LoadError text={T.loadError} onRetry={() => session.refetch()} /> : null}
    </AppPage>
  );
}
