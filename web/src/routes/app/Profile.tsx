// Màn Hồ sơ cá nhân (NT-26): Người thuê sửa họ tên, số điện thoại; email và loại tài khoản chỉ
// xem. Có lối sang Đổi mật khẩu. Lưu xong cache phiên nhận hồ sơ mới (menu đổi tên ngay).
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { type ProfileOut, useSession, useUpdateProfile } from "@/api/account";
import { ApiError } from "@/api/client";
import { useMyDrivingScore } from "@/api/trips";
import { Button } from "@/components/Button";
import { TextField } from "@/components/TextField";
import { RENTER_KIND_TEXT, SECTION_TEXT, PROFILE_TEXT as T } from "@/copy/account";
import { errorText } from "@/copy/errors";
import { DRIVING_TEXT } from "@/copy/trip";
import { formatAverage } from "@/lib/driving";
import { FormAlert, FormNote } from "@/routes/account/AccountLayout";
import { AppPage } from "./AppPage";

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
        <p className="m-0 text-body-md text-ink-tertiary">{T.readOnly}</p>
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
      {update.isSuccess ? <FormNote>{T.saved}</FormNote> : null}
      <Button type="submit" disabled={update.isPending} className="w-full">
        {update.isPending ? T.saving : T.save}
      </Button>
      <Button asChild variant="ghost" className="w-full">
        <Link to="/app/doi-mat-khau">{T.changePassword}</Link>
      </Button>
    </form>
  );
}

export default function Profile() {
  const session = useSession();
  return (
    <AppPage
      documentTitle={T.documentTitle}
      headline={T.headline}
      back={{ to: "/app", label: SECTION_TEXT.back }}
    >
      {session.data ? <ProfileForm user={session.data} /> : null}
    </AppPage>
  );
}
