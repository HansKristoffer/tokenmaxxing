import { isBot } from "@tokenmaxxing/core/bots.ts";
import type { MatchChatLine } from "@tokenmaxxing/core/games/wire.ts";
import { CHAT_MAX_LENGTH, mentionsIn } from "@tokenmaxxing/core/world.ts";
import { memo, useEffect, useRef, useState } from "react";
import { errorText } from "../errors.ts";
import { roomName, world } from "../game/world.ts";
import { conn, matchConn, town } from "../net.ts";
import { storage } from "../storage.ts";
import { hud, useHud } from "../store.ts";
import { hudCalm } from "./calm.ts";
import { DanceBar } from "./DanceBar.tsx";
import { chatRuns } from "./format.ts";
import { MentionInput } from "./MentionInput.tsx";
import { PrestigeMini } from "./PrestigeMini.tsx";
import { QuickReplies } from "./QuickReplies.tsx";
import { useJustSaid } from "./said.ts";
import { AvatarImage, Pills } from "./ui.tsx";

/** `@feedback <text>` pins the rest on the Tavern's request pile instead of saying it. */
const FEEDBACK = /^@feedback(?:\s+|$)/i;

/** Who's online in this room (people, not the town's bots), you first, then by name. */
const onlineHere = () =>
  [...world.avatars.values()]
    .filter((a) => a.info.online && !isBot(a.info.id))
    .sort((a, b) => {
      const isMe = (id: number) => id === world.selfId;
      const youFirst = Number(isMe(b.info.id)) - Number(isMe(a.info.id));
      return youFirst || a.info.name.localeCompare(b.info.name);
    })
    .map((a) => a.info);

/**
 * "● 3 online" with the first few faces; hover (or focus) lists everyone online in the room and their
 * company, and a name opens their card. The list is read when it opens, so it's never stale.
 */
function WhosHere({ count }: { count: number }) {
  const [people, setPeople] = useState(onlineHere);
  const refresh = () => setPeople(onlineHere());
  // biome-ignore lint/correctness/useExhaustiveDependencies: the list is read again whenever the count changes
  useEffect(refresh, [count]);
  const companies = useHud((s) => s.companies);
  const companyName = (id: number | null) =>
    id === null ? "Freelancer" : (companies.find((c) => c.id === id)?.name ?? "A company");
  return (
    <span className="whos-here">
      <button
        type="button"
        className="whos-here-chip"
        aria-label={`${count} online here`}
        onMouseEnter={refresh}
        onFocus={refresh}
      >
        <span className="online-dot" aria-hidden="true" />
        <span className="whos-here-faces" aria-hidden="true">
          {people.slice(0, 3).map((p) => (
            <AvatarImage key={p.id} look={p.look} scale={1} />
          ))}
        </span>
        {count} online
      </button>
      <ul className="panel whos-here-list" aria-label="Online here">
        {people.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => hud.set({ panel: { kind: "card", userId: p.id } })}>
              <AvatarImage look={p.look} scale={2} />
              <span>
                <strong>
                  {p.name}
                  {p.id === world.selfId && <span className="muted"> (you)</span>}
                </strong>
                <small className="muted">{companyName(p.companyId)}</small>
              </span>
              <span className="muted small">
                <PrestigeMini rank={p.prestige?.rank ?? 0} /> Lv{p.level}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </span>
  );
}

/** A chat line with `@name` highlighted; mentions of me stand out more. */
function Text({ text, me }: { text: string; me: string | undefined }) {
  return (
    <span>
      {text.split(/(@[a-z0-9][a-z0-9._-]{1,31})/gi).map((part, i) =>
        i % 2 === 1 ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts of one immutable string
          <span key={i} className={part.slice(1).toLowerCase() === me ? "mention me" : "mention"}>
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </span>
  );
}

/** The lines, kept apart from the input so typing doesn't redo all of them. */
const ChatLines = memo(function ChatLines({
  chat,
  inGame,
  myId,
  myName,
}: {
  chat: MatchChatLine[];
  inGame: boolean;
  myId: number | undefined;
  myName: string | undefined;
}) {
  const list = useRef<HTMLOListElement>(null);
  // The tournament champion's title: a crown by their name until the next tournament has a winner.
  const champ = useHud((s) => s.tournament?.champion?.userId);
  const runs = chatRuns(chat);
  // The newest line stays in view as lines arrive, unless I've scrolled up to read; my own line always shows.
  const stuck = useRef(true);
  useEffect(() => {
    if (stuck.current || chat[chat.length - 1]?.userId === myId)
      list.current?.scrollTo(0, list.current.scrollHeight);
  }, [chat, myId]);
  return (
    <ol
      ref={list}
      onScroll={(e) => {
        const el = e.currentTarget;
        stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
      }}
    >
      {chat.length === 0 && (
        <li className="muted">{inGame ? "Players and watchers talk here." : "No messages yet. Say hi!"}</li>
      )}
      {runs.map(({ line: l, n }) => {
        const mentionsMe = !!myName && mentionsIn(l.text).includes(myName);
        return (
          <li key={l.id} className={mentionsMe ? "mentions-me" : ""}>
            {l.userId === 0 ? (
              <span className="author">{l.name}</span>
            ) : (
              <button
                type="button"
                className={`author${l.userId === myId ? " me" : ""}`}
                onClick={() => hud.set({ panel: { kind: "card", userId: l.userId } })}
              >
                {l.userId === champ && <span title="Tournament champion">👑 </span>}
                {l.name}
              </button>
            )}
            <Text text={l.text} me={myName} />
            {n > 1 && <span className="muted small"> ×{n}</span>}
          </li>
        );
      })}
    </ol>
  );
});

const OPEN_KEY = "tokenmaxxing.chatOpen";

const SAID_MS = 12_000;
const SAID_LINES = 3;
/** The chat of a calm HUD while nobody types: what was just said, for a while, and the key that opens it all. */
function QuietChat({ said, onOpen }: { said: MatchChatLine[]; onOpen: () => void }) {
  return (
    <div className="chat-dock quiet">
      {said.length > 0 && (
        <button type="button" className="said" aria-label="Open the chat" onClick={onOpen}>
          {said.map((l) => (
            <span key={l.id}>
              <b>{l.name}</b> {l.text}
            </span>
          ))}
        </button>
      )}
      <button type="button" className="view-key" title="Chat (Enter)" onClick={onOpen}>
        <kbd>Enter</kbd>
        <span>chat</span>
      </button>
    </div>
  );
}

/**
 * The room's chat. Beside a match (`match`) there's the match's own chat too, for its players and
 * whoever is watching, and it starts there. Memoised: the panels it sits beside re-render often.
 */
export const Chat = memo(function Chat({ match = false }: { match?: boolean }) {
  const [tab, setTab] = useState<"game" | "room">(match ? "game" : "room");
  const inGame = match && tab === "game";
  const roomChat = useHud((s) => s.chat);
  const gameChat = useHud((s) => s.matchChat);
  const chat: MatchChatLine[] = inGame ? gameChat : roomChat;
  const room = useHud((s) => s.room);
  const here = useHud((s) => s.occupancy[s.room] ?? 0);
  const focus = useHud((s) => s.chatFocus);
  const myId = useHud((s) => s.me?.userId);
  const myName = useHud((s) => s.me?.name);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // Folded away to a small tab (kept between visits); lines that come in meanwhile are counted on it.
  const [unfolded, setOpen] = useState(() => storage.getItem(OPEN_KEY) !== "0");
  const [unread, setUnread] = useState(0);
  // On a calm HUD it is open while one types or points at it, and that is not kept.
  const isCalm = hudCalm.use() && !match;
  const [isTalking, setTalking] = useState(false);
  const open = isCalm ? isTalking : unfolded;
  const status = useHud((s) => s.status);
  const said = useJustSaid(roomChat, SAID_LINES, SAID_MS, `${status} ${room}`, isCalm);
  const settle = (isLeft: boolean) => {
    if (isCalm && isLeft) setTalking(false);
  };
  const seen = useRef<{ id: number | string | undefined; room: string }>({ id: undefined, room: "" });
  const setShown = (v: boolean) => {
    if (isCalm) return setTalking(v);
    setOpen(v);
    storage.setItem(OPEN_KEY, v ? "1" : "0");
    if (v) setUnread(0);
  };
  const last = roomChat[roomChat.length - 1];
  // biome-ignore lint/correctness/useExhaustiveDependencies: reacts to a new last line only
  useEffect(() => {
    const prev = seen.current;
    seen.current = { id: last?.id, room };
    // First look, or a new room's backlog: nothing "just said".
    if (!last || prev.room !== room || prev.id === last.id) return;
    if (!open && last.userId !== myId) setUnread((n) => n + 1);
  }, [last?.id, room]);
  const say = (t: string) => (inGame ? matchConn!.say(t) : conn.say(t));

  // Enter asks for the chat; one opening beside a panel doesn't take the focus on its own.
  const focused = useRef(focus);
  const wantInput = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reacts to a new Enter (`focus`) only
  useEffect(() => {
    if (focus !== focused.current) {
      wantInput.current = true;
      if (!open) setShown(true);
      else input.current?.focus();
    }
    focused.current = focus;
  }, [focus]);
  useEffect(() => {
    if (open && wantInput.current) input.current?.focus();
    wantInput.current = false;
  }, [open]);

  if (!open && isCalm)
    return (
      <QuietChat
        said={said}
        onOpen={() => {
          wantInput.current = true;
          setTalking(true);
        }}
      />
    );
  if (!open) {
    return (
      <div className="chat-dock folded">
        <button
          type="button"
          className="panel chat-tab"
          aria-label={unread ? `Open chat, ${unread} new` : "Open chat"}
          onClick={() => setShown(true)}
        >
          💬{unread > 0 && <span className="count">{unread > 9 ? "9+" : unread}</span>}
        </button>
      </div>
    );
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: only says when the pointer or the caret is done with the chat
    <div
      className="chat-dock"
      onBlur={(e) => settle(!e.currentTarget.contains(e.relatedTarget) && !e.currentTarget.matches(":hover"))}
      onMouseLeave={(e) => settle(!e.currentTarget.contains(document.activeElement))}
    >
      <section className="panel chat" aria-label="Chat">
        <header className={match ? "box-head" : "box-head bare"}>
          {match ? (
            <Pills
              value={tab}
              options={[
                ["game", "🎮 Game"],
                ["room", `📍 ${roomName(room)}`],
              ]}
              onChange={(t) => {
                setTab(t);
                setError(null);
              }}
            />
          ) : (
            <span className="plaque">{roomName(room)}</span>
          )}
          <span className="box-tags">
            {!inGame && <WhosHere key={room} count={here} />}
            <button
              type="button"
              className="chat-fold"
              aria-label="Hide chat"
              onClick={() => setShown(false)}
            >
              –
            </button>
          </span>
        </header>
        <ChatLines key={inGame ? "game" : room} chat={chat} inGame={inGame} myId={myId} myName={myName} />
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const t = text.trim();
            if (!t) return input.current?.blur();
            setText("");
            setError(null);
            const feedback = FEEDBACK.exec(t);
            try {
              if (feedback) {
                await town.requestAdd(t.slice(feedback[0].length));
                hud.set({
                  notice: { text: "📌 Pinned on the Tavern's request pile. Thanks!", at: Date.now() },
                });
              } else {
                await say(t);
              }
            } catch (err) {
              setError(errorText(err));
              // A request takes a while to write: give it back to fix, rather than lose it.
              if (feedback) setText(t);
            }
          }}
        >
          <MentionInput
            inputRef={input}
            label="Chat"
            value={text}
            onChange={setText}
            maxLength={CHAT_MAX_LENGTH}
            placeholder={inGame ? "Say to this game's table" : "Say: press Enter to chat, @ to mention"}
            onEscape={(el) => el.blur()}
          />
        </form>
        {error && <p className="error small">{error}</p>}
        <QuickReplies say={say} onError={setError} />
        <DanceBar onError={setError} />
      </section>
    </div>
  );
});
