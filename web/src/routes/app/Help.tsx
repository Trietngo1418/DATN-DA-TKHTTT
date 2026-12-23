// Màn Trợ giúp (NT-24; story 9.8, làm lại 23/12): ô hỏi trên cùng, câu trả lời mới nhất ngay dưới, rồi
// câu hỏi hay gặp và số đội vận hành gọi được bằng một chạm. Người thuê hỏi, server lấy số liệu của
// chính người đó rồi gọi dịch vụ AI; câu trả lời có thể kèm một lối mở màn; AI lỗi, quá hạn hay mất
// mạng thì báo tạm bận, có nút hỏi lại; rời màn là mất cuộc trò chuyện.
import { type FormEvent, useRef, useState } from "react";
import { Link } from "react-router";
import { type ChatLink, useChat } from "@/api/chat";
import { ApiError } from "@/api/client";
import { Button } from "@/components/Button";
import { errorText } from "@/copy/errors";
import { HELP_LINK_TEXT as L, HELP_TEXT as T } from "@/copy/help";
import { HELP_TEXT as S } from "@/copy/support";
import { HELP_HOTLINE } from "@/lib/hotline";
import { FormAlert } from "@/routes/account/AccountLayout";
import { AppPage, useAccountBack } from "./AppPage";
import { historyOf, isBusyError, lastAnswer, type Turn, vehicleCodeOf } from "./helpChat";
import { RENTER_PATHS } from "./menu";
import { damagePath } from "./paths";
import { PlaceRow } from "./RideShell";

const MAX_LENGTH = 500;

const LINK_PATHS: Record<Exclude<ChatLink, "none">, string> = {
  // Không biết xe nào thì mở mục "Khiếu nại và báo hỏng"; có mã xe thì mở thẳng màn Báo hỏng xe đó.
  damage_report: RENTER_PATHS.support,
  tariffs: RENTER_PATHS.tariffs,
  wallet: RENTER_PATHS.wallet,
  trips: RENTER_PATHS.trips,
  map: "/app",
};

function linkOf(turn: Extract<Turn, { role: "assistant" }>): { to: string; label: string } | null {
  if (turn.link === "none") return null;
  if (turn.link === "damage_report" && turn.code) {
    return { to: damagePath(turn.code), label: T.damageFor(turn.code) };
  }
  return { to: LINK_PATHS[turn.link], label: L[turn.link] };
}

function Answer({ turn, onRetry }: { turn: Turn; onRetry?: () => void }) {
  if (turn.role === "user") return null;
  const link = turn.role === "assistant" ? linkOf(turn) : null;
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="m-0 w-full whitespace-pre-line text-pretty rounded-xl bg-mist px-4 py-3 text-body-lg text-ink">
        <span className="sr-only">{T.bot}: </span>
        {turn.role === "busy" ? T.busy : turn.text}
      </p>
      {link ? (
        <Button asChild variant="ghost" size="md">
          <Link to={link.to}>{link.label}</Link>
        </Button>
      ) : null}
      {onRetry ? (
        <Button variant="ghost" size="md" onClick={onRetry}>
          {T.retry}
        </Button>
      ) : null}
    </div>
  );
}

/** Câu hỏi kèm câu trả lời, câu mới nhất trước. Câu đang chờ thì chưa có câu trả lời. */
export function pairsOf(turns: readonly Turn[]): { question: Turn; answer: Turn | null }[] {
  const pairs: { question: Turn; answer: Turn | null }[] = [];
  for (const t of turns) {
    if (t.role === "user") pairs.unshift({ question: t, answer: null });
    else if (pairs[0]) pairs[0].answer = t;
  }
  return pairs;
}

export default function Help() {
  const back = useAccountBack();
  const chat = useChat();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const nextId = useRef(0);
  const listRef = useRef<HTMLOListElement>(null);
  const pending = chat.isPending;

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
              ? {
                  id: nextId.current++,
                  role: "assistant",
                  text: out.reply,
                  link: out.link,
                  code: vehicleCodeOf(out.reply, text),
                }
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
  const asked = new Set(turns.map((t) => (t.role === "user" ? t.text : "")));
  const suggestions = T.suggestions.filter((q) => !asked.has(q));

  return (
    <AppPage documentTitle={T.documentTitle} headline={T.headline} back={back}>
      <div className="flex flex-col gap-6">
        <p className="sr-only" role="status" aria-live="polite">
          {announce}
        </p>
        <div className="flex flex-col gap-2">
          <form noValidate onSubmit={onSubmit} className="flex gap-2">
            <input
              aria-label={T.inputLabel}
              placeholder={T.placeholder}
              maxLength={MAX_LENGTH}
              autoComplete="off"
              enterKeyHint="send"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (chat.isError) chat.reset();
              }}
              className="h-14 min-w-0 flex-1 rounded-md border-[1.5px] border-line bg-card px-4 text-body-lg text-ink placeholder:text-ink-tertiary hover:border-ink-tertiary focus-visible:border-ink"
            />
            {/* aria-disabled thay cho disabled: nút giữ tiêu điểm trong lúc chờ trả lời. */}
            <Button type="submit" className="h-14 shrink-0" aria-disabled={pending || undefined}>
              {T.send}
            </Button>
          </form>
          {left <= 50 ? (
            <p className="num m-0 text-body-md text-ink-secondary">{T.remaining(left)}</p>
          ) : null}
        </div>
        {showError ? (
          <FormAlert>
            {code === "CHAT_RATE_LIMITED"
              ? T.rateLimited
              : code === "CHAT_DAILY_LIMITED"
                ? T.dailyLimited
                : errorText(code)}
          </FormAlert>
        ) : null}
        {turns.length > 0 ? (
          <ol
            ref={listRef}
            tabIndex={-1}
            aria-label={T.conversation}
            className="m-0 flex list-none flex-col gap-6 p-0 outline-none"
          >
            {pairsOf(turns).map(({ question, answer: a }) => (
              <li key={question.id} className="flex flex-col gap-2.5">
                <p className="m-0 text-pretty font-semibold text-body-lg text-ink">
                  <span className="sr-only">{T.you}: </span>
                  {question.role === "user" ? question.text : null}
                </p>
                {a ? (
                  <Answer turn={a} onRetry={a === last ? retry : undefined} />
                ) : (
                  <p
                    aria-hidden
                    className="m-0 rounded-xl bg-mist px-4 py-3 text-body-lg text-ink-secondary motion-safe:animate-pulse"
                  >
                    {T.thinking}…
                  </p>
                )}
              </li>
            ))}
          </ol>
        ) : null}
        {suggestions.length > 0 ? (
          <section aria-labelledby="help-suggestions">
            <h2 id="help-suggestions" className="m-0 font-normal text-body-md text-ink-secondary">
              {T.suggestionsLabel}
            </h2>
            <ul className="m-0 p-0">
              {suggestions.map((q) => (
                <PlaceRow key={q} name={q} onClick={() => askFromButton(q, turns)} />
              ))}
            </ul>
          </section>
        ) : null}
        <section
          aria-labelledby="tro-giup-goi"
          className="flex flex-wrap items-center justify-between gap-3 border-line border-t pt-5"
        >
          <div>
            <h2 id="tro-giup-goi" className="m-0 font-normal text-body-md text-ink-secondary">
              {S.hotline}
            </h2>
            <p className="num m-0 font-semibold text-ink text-title-dialog">{HELP_HOTLINE.label}</p>
          </div>
          <Button asChild variant="ghost">
            <a href={`tel:${HELP_HOTLINE.tel}`} aria-label={S.callLabel(HELP_HOTLINE.label)}>
              {S.call}
            </a>
          </Button>
        </section>
      </div>
    </AppPage>
  );
}
