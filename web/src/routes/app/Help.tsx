// Màn Trợ giúp (NT-24; story 9.8 và lối gọi đội vận hành của review app người thuê). Đang có chuyến
// thì lối "Về chuyến đang đi" lên đầu. Giữa màn là trợ lý: người thuê hỏi, server lấy số liệu của
// chính người đó rồi gọi dịch vụ AI; câu trả lời có thể kèm một lối mở màn; AI lỗi, quá hạn hay mất
// mạng thì báo tạm bận, có nút hỏi lại; rời màn là mất cuộc trò chuyện. Dưới cùng là số đội vận
// hành gọi được bằng một chạm.
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { type ChatLink, useChat } from "@/api/chat";
import { ApiError } from "@/api/client";
import { useCurrentTrip } from "@/api/trips";
import { Button } from "@/components/Button";
import { TextField } from "@/components/TextField";
import { SECTION_TEXT } from "@/copy/account";
import { errorText } from "@/copy/errors";
import { HELP_LINK_TEXT as L, HELP_TEXT as T } from "@/copy/help";
import { HELP_TEXT as S } from "@/copy/support";
import { HELP_HOTLINE } from "@/lib/hotline";
import { FormAlert } from "@/routes/account/AccountLayout";
import { AppPage } from "./AppPage";
import { historyOf, isBusyError, lastAnswer, type Turn } from "./helpChat";
import { RENTER_PATHS } from "./menu";
import { APP_PATHS } from "./paths";
import { withCode } from "./UnlockDialogs";

const MAX_LENGTH = 500;

const LINK_PATHS: Record<Exclude<ChatLink, "none">, string> = {
  // Màn Báo hỏng riêng chưa có route: tạm mở mục "Khiếu nại và báo hỏng".
  damage_report: RENTER_PATHS.support,
  tariffs: RENTER_PATHS.tariffs,
  wallet: RENTER_PATHS.wallet,
  trips: RENTER_PATHS.trips,
  map: "/app",
};

const BUBBLE = "m-0 max-w-[85%] whitespace-pre-line text-pretty rounded-2xl px-4 py-3 text-body-lg";

function Bubble({ turn, onRetry }: { turn: Turn; onRetry?: () => void }) {
  if (turn.role === "user") {
    return (
      <p className={`${BUBBLE} rounded-br-md bg-ink text-card`}>
        <span className="sr-only">{T.you}: </span>
        {turn.text}
      </p>
    );
  }
  if (turn.role === "busy") {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className={`${BUBBLE} rounded-bl-md bg-mist text-ink-secondary`}>
          <span className="sr-only">{T.bot}: </span>
          {T.busy}
        </p>
        {onRetry ? (
          <Button variant="text" size="md" onClick={onRetry} className="-ml-1">
            {T.retry}
          </Button>
        ) : null}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-start gap-2">
      <p className={`${BUBBLE} rounded-bl-md bg-mist text-ink`}>
        <span className="sr-only">{T.bot}: </span>
        {turn.text}
      </p>
      {turn.link !== "none" ? (
        <Button asChild variant="ghost" size="md">
          <Link to={LINK_PATHS[turn.link]}>{L[turn.link]}</Link>
        </Button>
      ) : null}
    </div>
  );
}

export default function Help() {
  const trip = useCurrentTrip().data;
  const chat = useChat();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const nextId = useRef(0);
  const lastRef = useRef<HTMLLIElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const pending = chat.isPending;

  // Có lượt mới thì cuộn cho lượt cuối vào khung nhìn; lúc mới mở màn thì không cuộn.
  // biome-ignore lint/correctness/useExhaustiveDependencies: chạy theo số lượt và lúc chờ trả lời.
  useEffect(() => {
    if (turns.length === 0) return;
    lastRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [turns.length, pending]);

  function ask(question: string, previous: Turn[]) {
    const text = question.trim();
    if (!text || pending) return;
    const asked: Turn[] = [...previous, { id: nextId.current++, role: "user", text }];
    setTurns(asked);
    setDraft("");
    chat.mutate(
      { message: text, history: historyOf(previous) },
      {
        onSuccess: (out) =>
          setTurns([
            ...asked,
            out.reply
              ? { id: nextId.current++, role: "assistant", text: out.reply, link: out.link }
              : { id: nextId.current++, role: "busy", question: text },
          ]),
        onError: (err) => {
          if (isBusyError(err)) {
            setTurns([...asked, { id: nextId.current++, role: "busy", question: text }]);
            return;
          }
          // Hỏi quá nhanh hay câu không hợp lệ: bỏ lượt vừa hỏi, trả câu hỏi về ô nhập.
          setTurns(previous);
          setDraft(text);
        },
      },
    );
  }

  /** Câu hỏi hay gặp và nút hỏi lại biến mất sau khi bấm: đưa tiêu điểm về danh sách lượt. */
  function askFromButton(question: string, previous: Turn[]) {
    ask(question, previous);
    requestAnimationFrame(() => listRef.current?.focus({ preventScroll: true }));
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    ask(draft, turns);
  }

  const last = turns.at(-1);
  const retry =
    last?.role === "busy" && !pending
      ? () => askFromButton(last.question, turns.slice(0, -2))
      : undefined;
  const answer = lastAnswer(turns);
  const announce = pending
    ? T.thinking
    : answer?.role === "assistant"
      ? answer.text
      : answer
        ? T.busy
        : "";
  const code = chat.error instanceof ApiError ? chat.error.code : null;
  const showError = chat.isError && !isBusyError(chat.error);
  const left = MAX_LENGTH - draft.length;

  return (
    <AppPage
      documentTitle={T.documentTitle}
      headline={T.headline}
      lede={T.lede}
      back={{ to: "/app", label: SECTION_TEXT.back }}
    >
      <div className="flex flex-col gap-6">
        {trip ? (
          <section className="-mx-4 flex flex-col gap-3 rounded-xl bg-mint p-4">
            <p className="m-0 text-body-lg font-semibold text-ink">
              {withCode(S.tripOpen(trip.vehicle_code), trip.vehicle_code)}
            </p>
            <p className="-mt-2 m-0 text-body-md text-ink-secondary">{S.tripNote}</p>
            <Button asChild className="w-full">
              <Link to={APP_PATHS.trip}>{S.toTrip}</Link>
            </Button>
          </section>
        ) : null}
        <p className="sr-only" role="status" aria-live="polite">
          {announce}
        </p>
        {turns.length === 0 ? (
          <section aria-labelledby="help-suggestions" className="flex flex-col gap-3">
            <h2 id="help-suggestions" className="m-0 text-body-md font-medium text-ink-secondary">
              {T.suggestionsLabel}
            </h2>
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
              {T.suggestions.map((q) => (
                <li key={q}>
                  <button
                    type="button"
                    onClick={() => askFromButton(q, turns)}
                    className="inline-flex min-h-touch cursor-pointer items-center rounded-pill bg-mist px-4 text-left text-button-md font-medium text-ink transition-colors hover:bg-line/50"
                  >
                    {q}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <ol
            ref={listRef}
            tabIndex={-1}
            aria-label={T.conversation}
            className="m-0 flex list-none flex-col gap-4 p-0 outline-none"
          >
            {turns.map((t, i) => (
              <li
                key={t.id}
                ref={i === turns.length - 1 && !pending ? lastRef : undefined}
                className={t.role === "user" ? "flex justify-end" : undefined}
              >
                <Bubble turn={t} onRetry={t === last ? retry : undefined} />
              </li>
            ))}
            {pending ? (
              <li ref={lastRef} className="text-body-md text-ink-tertiary" aria-hidden="true">
                {T.thinking}…
              </li>
            ) : null}
          </ol>
        )}
        {showError ? (
          <FormAlert>{code === "CHAT_RATE_LIMITED" ? T.rateLimited : errorText(code)}</FormAlert>
        ) : null}
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-3">
          <TextField
            label={T.inputLabel}
            hint={left <= 50 ? T.remaining(left) : undefined}
            maxLength={MAX_LENGTH}
            autoComplete="off"
            enterKeyHint="send"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (chat.isError) chat.reset();
            }}
          />
          {/* aria-disabled thay cho disabled: nút giữ tiêu điểm trong lúc chờ trả lời. */}
          <Button
            type="submit"
            aria-disabled={pending || !draft.trim() ? true : undefined}
            className="w-full aria-disabled:cursor-not-allowed aria-disabled:bg-mist aria-disabled:text-ink-tertiary aria-disabled:hover:bg-mist"
          >
            {T.send}
          </Button>
        </form>
        <p className="m-0 text-body-md text-ink-tertiary">{T.scope}</p>
        <section
          aria-labelledby="tro-giup-goi"
          className="flex flex-col gap-3 border-line border-t pt-6"
        >
          <h2
            id="tro-giup-goi"
            className="m-0 font-mono text-label-mono uppercase text-ink-tertiary"
          >
            {S.hotline}
          </h2>
          <p className="m-0 font-display-type text-display-xs uppercase leading-none text-ink num">
            {HELP_HOTLINE.label}
          </p>
          <Button asChild variant="ghost" className="w-full">
            <a href={`tel:${HELP_HOTLINE.tel}`} aria-label={S.callLabel(HELP_HOTLINE.label)}>
              {S.call}
            </a>
          </Button>
        </section>
      </div>
    </AppPage>
  );
}
