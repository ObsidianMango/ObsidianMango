"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  BookOpen, Check, ChevronDown, Copy, Crown, Drama, ExternalLink, Eye, EyeOff,
  Layers, LockKeyhole, Minus, Plus, Share2, Shield, Swords, UsersRound, X,
} from "lucide-react";
import {
  MAX_NAME_LENGTH, MAX_PLAYERS, MIN_PLAYERS, ROLE_INFO, ROLES, ROOM_CODE,
  normalizeCode, roleCounts, type Card, type DeckMode, type Role, type RoleCounts,
  type RoomView, type TablePlayer,
} from "../lib/treachery";

const ROLE_ICONS = { leader: Crown, guardian: Shield, assassin: Swords, traitor: Drama };
const RECENT_ROOM = "treachery.recent";
const PENDING_ROOM = "treachery.pending";
const RULES_URL = "https://mtgtreachery.net/en/#how-to-play";
const session = new Map<string, string>();

function seatKey(code: string) {
  return "treachery.seat." + code;
}

function readSaved(key: string) {
  try {
    return localStorage.getItem(key) ?? session.get(key) ?? "";
  } catch {
    return session.get(key) ?? "";
  }
}

function save(key: string, value: string) {
  session.set(key, value);
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // This tab can still play when the browser disables persistent storage.
  }
}

function newKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function setRoomUrl(code: string) {
  const url = new URL(location.href);
  if (code) url.searchParams.set("room", code);
  else url.searchParams.delete("room");
  history.replaceState(null, "", url);
}

function inviteUrl(code: string) {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set("room", code);
  return url.href;
}

class RequestError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request(action: string, body: Record<string, unknown>) {
  let response: Response;
  try {
    const apiOrigin = document.querySelector<HTMLMetaElement>('meta[name="treachery-api-origin"]')?.content || location.origin;
    response = await fetch(new URL("/api/room/" + action, apiOrigin), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new RequestError(0, "Couldn’t reach the table. Check your connection and try again.");
  }
  const data = await response.json().catch(() => null) as { room?: RoomView; card?: Card; error?: string } | null;
  if (!response.ok || !data?.room) throw new RequestError(response.status, data?.error ?? "The table didn’t respond. Try again.");
  return { room: data.room, card: data.card };
}

function message(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}

function RoleIcon({ role, size = 20 }: { role: Role; size?: number }) {
  const Icon = ROLE_ICONS[role];
  return <Icon size={size} strokeWidth={1.55} aria-hidden="true" />;
}

function DeckMix({ counts }: { counts: RoleCounts }) {
  return (
    <div className="deck-mix" aria-label="Cards in this deck">
      {ROLES.map((role) => (
        <div className={"mix-role " + role} key={role} data-empty={!counts[role]}>
          <span className="mix-emblem"><RoleIcon role={role} size={18} /><strong>{counts[role]}</strong></span>
          <span>{ROLE_INFO[role].title}</span>
        </div>
      ))}
    </div>
  );
}

function Dialog({ label, children, dialogRef }: {
  label: string;
  children: ReactNode;
  dialogRef: React.RefObject<HTMLDialogElement | null>;
}) {
  return (
    <dialog ref={dialogRef} aria-label={label} className="dialog">
      <div className="dialog-top">
        <h2>{label}</h2>
        <form method="dialog"><button className="icon-button" aria-label="Close"><X size={21} /></button></form>
      </div>
      {children}
    </dialog>
  );
}

function NameField() {
  return (
    <label className="field">
      <span>Your name</span>
      <input name="name" placeholder="Name at the table" maxLength={MAX_NAME_LENGTH} autoComplete="nickname" required />
    </label>
  );
}

function Cover({ joining }: { joining: boolean }) {
  return (
    <section className="cover">
      <img className="cover-image" src="./treachery-crown.webp" alt="" fetchPriority="high" />
      <div className="cover-shade" />
      <div className="cover-line" aria-hidden="true" />
      <div className="cover-copy">
        <div className="cover-caption"><span /> Commander · Hidden roles</div>
        <h1>{joining ? "Take your seat." : <>Deal in <em>secret.</em></>}</h1>
        <p>{joining ? "Your card will be dealt to this phone." : "One invite for the table. One secret identity for each player."}</p>
        {!joining && <a className="button secondary cover-preview" href="?preview=1">
          <Eye size={17} aria-hidden="true" /> Preview cards
        </a>}
      </div>
    </section>
  );
}

function CardDisplay({ card, visibleToTable }: { card: Card | null; visibleToTable: boolean }) {
  if (!card) return (
    <div className="playing-card card-back" aria-label="Face-down identity card">
      <div className="card-ornament" aria-hidden="true"><Crown size={51} strokeWidth={1.15} /></div>
      <span className="card-back-label">Identity</span>
      <div className="card-corner top-left" /><div className="card-corner bottom-right" />
    </div>
  );
  return (
    <div className={"playing-card card-front " + card.role}>
      <div className="face-status">{visibleToTable ? <Eye size={15} /> : <LockKeyhole size={14} />}
        {visibleToTable ? "Face up at the table" : "Private view"}
      </div>
      <div className="front-emblem"><RoleIcon role={card.role} size={47} /></div>
      {card.oracle && <span className="card-role">{ROLE_INFO[card.role].title}</span>}
      <h3>{card.title}</h3>
      <p>{ROLE_INFO[card.role].goal}</p>
      {card.oracle && <a className="card-link" href={card.oracle} target="_blank" rel="noreferrer">
        Card &amp; abilities <ExternalLink size={14} aria-hidden="true" />
      </a>}
    </div>
  );
}

function IdentityView({ card, visibleToTable, busy = "", onPeek, onUnveil }: {
  card: Card | null;
  visibleToTable: boolean;
  busy?: string;
  onPeek: () => void;
  onUnveil: () => void;
}) {
  return <>
    <div className="play-card-area"><CardDisplay card={card} visibleToTable={visibleToTable} /></div>
    {!visibleToTable && <div className="identity-controls">
      <button className="button primary" disabled={Boolean(busy)} onClick={onPeek}>
        {card ? <EyeOff size={19} /> : <Eye size={19} />}
        {busy === "peek" ? "Opening…" : card ? "Hide my card" : "Peek privately"}
      </button>
      <button className="button secondary" disabled={Boolean(busy)} onClick={onUnveil}>Unveil to table</button>
    </div>}
  </>;
}

const EXAMPLE_IDENTITIES = {
  leader: "The Lich Queen",
  guardian: "The Bodyguard",
  assassin: "The Pyromancer",
  traitor: "The Banisher",
} satisfies Record<Role, string>;

function CardPreview() {
  const [role, setRole] = useState<Role>("guardian");
  const [mode, setMode] = useState<DeckMode>("identities");
  const [face, setFace] = useState<"down" | "private" | "up">("down");
  const visibleToTable = role === "leader" || face === "up";
  const title = mode === "identities" ? EXAMPLE_IDENTITIES[role] : ROLE_INFO[role].title;
  const oracle = mode === "identities"
    ? "https://mtgtreachery.net/rules/oracle/?card=" + title.toLowerCase().replaceAll(" ", "-")
    : undefined;
  const shown = visibleToTable || face === "private" ? { role, title, oracle } : null;

  return (
    <main className="table-main card-preview">
      <div className="table-heading">
        <div>
          <h1>Card preview</h1>
          <p>Try a private peek and an unveil on your own.</p>
        </div>
        <a className="text-button preview-back" href="./">Back to setup</a>
      </div>
      <section className="identity-panel panel" aria-label="Sample identity card">
        <div className="preview-settings">
          <label className="field">
            <span>Role</span>
            <span className="select-wrap">
              <select value={role} onChange={(event) => {
                setRole(event.target.value as Role);
                setFace("down");
              }}>
                {ROLES.map((role) => <option key={role} value={role}>{ROLE_INFO[role].title}</option>)}
              </select>
              <ChevronDown size={17} aria-hidden="true" />
            </span>
          </label>
          <label className="field">
            <span>Card set</span>
            <span className="select-wrap">
              <select value={mode} onChange={(event) => {
                setMode(event.target.value as DeckMode);
                setFace("down");
              }}>
                <option value="identities">Named identities</option>
                <option value="roles">Roles only</option>
              </select>
              <ChevronDown size={17} aria-hidden="true" />
            </span>
          </label>
        </div>
        <IdentityView card={shown} visibleToTable={visibleToTable}
          onPeek={() => setFace(face === "private" ? "down" : "private")}
          onUnveil={() => setFace("up")} />
        {role === "leader" ? <p className="preview-reset hint">The Leader starts face up.</p> :
          face === "up" && <div className="preview-reset">
            <button className="button secondary" onClick={() => setFace("down")}>Turn face down</button>
          </div>}
      </section>
    </main>
  );
}

function SeatRow({ player, room, allowRemove, onRemove }: {
  player: TablePlayer;
  room: RoomView;
  allowRemove: boolean;
  onRemove: () => void;
}) {
  const card = player.card;
  return (
    <li className="seat">
      <span className={"seat-mark " + (card?.role ?? "")}>
        {card ? <RoleIcon role={card.role} size={17} /> : <span aria-hidden="true">{Array.from(player.name)[0].toUpperCase()}</span>}
      </span>
      <div className="seat-name">
        <strong>{player.name}</strong>{player.id === room.self && <span className="you">You</span>}
      </div>
      {card ? (
        card.oracle
          ? <a className={"seat-detail seat-link " + card.role} href={card.oracle} target="_blank" rel="noreferrer"
              aria-label={player.name + "’s " + ROLE_INFO[card.role].title + " card: " + card.title}>
              {ROLE_INFO[card.role].title} <ExternalLink size={12} aria-hidden="true" />
            </a>
          : <span className={"seat-detail " + card.role}>{ROLE_INFO[card.role].title}</span>
      ) : <span className="seat-detail">{room.stage === "lobby" ? (player.id === room.host ? "Host" : "Joined") : "Face down"}</span>}
      {allowRemove && <button className="icon-button seat-remove" type="button" onClick={onRemove}
        aria-label={"Remove " + player.name}><X size={17} /></button>}
    </li>
  );
}

export default function Treachery({ preview = false }: { preview?: boolean }) {
  const [seats, setSeats] = useState(5);
  const [mode, setMode] = useState<DeckMode>("identities");
  const [invite, setInvite] = useState("");
  const [recent, setRecent] = useState("");
  const [token, setToken] = useState("");
  const [room, setRoom] = useState<RoomView | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [offline, setOffline] = useState(false);
  const [privateCard, setPrivateCard] = useState<{ card: Card; round: number } | null>(null);
  const [confirm, setConfirm] = useState<{ action: "unveil" | "rematch" | "remove"; player?: TablePlayer } | null>(null);
  const howTo = useRef<HTMLDialogElement>(null);
  const joinDialog = useRef<HTMLDialogElement>(null);
  const confirmDialog = useRef<HTMLDialogElement>(null);
  const linkField = useRef<HTMLInputElement>(null);
  const joining = Boolean(invite);

  function remember(view: RoomView, key: string) {
    save(seatKey(view.code), key);
    save(RECENT_ROOM, view.code);
    setRecent(view.code);
    setToken(key);
    setRoom(view);
    setInvite(view.code);
    setRoomUrl(view.code);
    setPrivateCard(null);
    setOffline(false);
  }

  const enterInvite = useCallback(async (code: string) => {
    setRoom(null);
    setError("");
    setInvite(code);
    setRoomUrl(code);
    const key = readSaved(seatKey(code));
    if (!key) return;
    setBusy("view");
    try {
      const result = await request("view", { code, token: key });
      setToken(key);
      setRoom(result.room);
    } catch (failure) {
      if (failure instanceof RequestError && failure.status === 403) save(seatKey(code), "");
      else setError(message(failure));
    } finally {
      setBusy("");
    }
  }, []);

  useEffect(() => {
    if (preview) return;
    const code = normalizeCode(new URLSearchParams(location.search).get("room") ?? "");
    setRecent(readSaved(RECENT_ROOM));
    setCanShare(typeof navigator.share === "function");
    if (ROOM_CODE.test(code)) void enterInvite(code);
    else if (code) setRoomUrl("");
  }, [enterInvite, preview]);

  const activeCode = room?.code;

  useEffect(() => {
    if (!activeCode || !token) return;
    let stopped = false;
    let inFlight = false;
    let timeout: ReturnType<typeof setTimeout>;

    async function refresh() {
      if (stopped || inFlight || document.hidden) return;
      inFlight = true;
      try {
        const next = await request("view", { code: activeCode, token });
        if (stopped) return;
        setRoom((live) => live && live.code === activeCode && next.room.revision >= live.revision ? next.room : live);
        setOffline(false);
      } catch (failure) {
        if (stopped) return;
        if (failure instanceof RequestError && (failure.status === 403 || failure.status === 404)) {
          setPrivateCard(null);
          setRoom(null);
          setError(message(failure));
          if (failure.status === 403) save(seatKey(activeCode!), "");
          return;
        }
        setOffline(true);
      } finally {
        inFlight = false;
        if (!stopped && !document.hidden) timeout = setTimeout(refresh, 2600);
      }
    }

    function visibility() {
      clearTimeout(timeout);
      if (document.hidden) setPrivateCard(null);
      else void refresh();
    }

    timeout = setTimeout(refresh, 1600);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      stopped = true;
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [activeCode, token]);

  async function createOrJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const name = String(new FormData(event.currentTarget).get("name") ?? "");
    const keyName = joining ? seatKey(invite) : PENDING_ROOM;
    const key = readSaved(keyName) || newKey();
    save(keyName, key);
    const action = joining ? "join" : "create";
    setBusy(action);
    setError("");
    try {
      const result = await request(action, { name, token: key, code: invite, seats, mode });
      remember(result.room, key);
      if (!joining) save(PENDING_ROOM, "");
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy("");
    }
  }

  function joinByCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem("code") as HTMLInputElement;
    const code = normalizeCode(input.value);
    if (!ROOM_CODE.test(code)) {
      input.setCustomValidity("Enter the eight-character room code.");
      input.reportValidity();
      return;
    }
    joinDialog.current?.close();
    void enterInvite(code);
  }

  async function act(action: string, player?: string) {
    if (!room || busy) return;
    setError("");
    setBusy(action);
    try {
      const result = await request(action, { code: room.code, token, round: room.round, player });
      setRoom((live) => live?.code === room.code && result.room.revision >= live.revision ? result.room : live);
      if (action === "peek" && result.card && !document.hidden) {
        setPrivateCard({ card: result.card, round: result.room.round });
      }
      if (action === "unveil" || action === "rematch") setPrivateCard(null);
      setOffline(false);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy("");
    }
  }

  async function copyInvite() {
    if (!room) return;
    const url = inviteUrl(room.code);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      linkField.current?.focus();
      linkField.current?.select();
      if (!document.execCommand("copy")) {
        setError("The invite is selected. Use your browser’s Copy option.");
        return;
      }
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function shareInvite() {
    if (!room) return;
    try {
      await navigator.share({ title: "Treachery Table", url: inviteUrl(room.code) });
    } catch (failure) {
      if (!(failure instanceof DOMException && failure.name === "AbortError")) await copyInvite();
    }
  }

  function ask(action: "unveil" | "rematch" | "remove", player?: TablePlayer) {
    setConfirm({ action, player });
    confirmDialog.current?.showModal();
  }

  const isHost = Boolean(room && room.self === room.host);
  const own = room?.players.find((player) => player.id === room.self);
  const leader = room?.players.find((player) => player.card?.role === "leader");
  const shownCard = own?.card ?? (privateCard?.round === room?.round ? privateCard?.card ?? null : null);
  const remaining = room ? room.seats - room.players.length : 0;
  const confirmation = confirm?.action === "unveil"
    ? { title: "Unveil your card?", detail: "Everyone at the table will see your identity.", button: "Unveil to table" }
    : confirm?.action === "rematch"
      ? { title: "Open the next round?", detail: "The current cards will be cleared. The same players and invite will carry over.", button: "Open next round" }
      : { title: "Remove this seat?", detail: (confirm?.player?.name ?? "This player") + " can join again using the invite.", button: "Remove seat" };

  return (
    <div className="site">
      <header className="site-header">
        <a className="brand" href="./"><span className="brand-mark"><Crown size={21} strokeWidth={1.6} /></span>Treachery Table</a>
        <button className="subtle-button help" type="button" onClick={() => howTo.current?.showModal()}>
          <BookOpen size={17} aria-hidden="true" /> How to play
        </button>
      </header>

      {preview ? <CardPreview /> : !room ? (
        <main className="home-grid">
          <Cover joining={joining} />
          <section className="home-panel panel" aria-labelledby="setup-title">
            <div className="panel-heading">
              <span className="heading-emblem">{joining ? <UsersRound size={23} /> : <Layers size={23} />}</span>
              <h2 id="setup-title">{joining ? "Join this table" : "Set up your table"}</h2>
              <p>{joining ? <>Room <strong className="room-code-small">{invite}</strong></> : "Choose the total number of players, including yourself."}</p>
            </div>
            {busy === "view" ? <p className="connection-message" role="status">Opening your seat…</p> : (
              <form className="setup-form" onSubmit={createOrJoin}>
                {!joining && <>
                  <div className="seats-setting">
                    <span className="field-label">Players</span>
                    <div className="stepper" aria-label="Player count">
                      <button type="button" className="icon-button" disabled={seats === MIN_PLAYERS} aria-label="One fewer player"
                        onClick={() => setSeats(seats - 1)}><Minus size={18} /></button>
                      <output aria-live="polite">{seats}</output>
                      <button type="button" className="icon-button" disabled={seats === MAX_PLAYERS} aria-label="One more player"
                        onClick={() => setSeats(seats + 1)}><Plus size={18} /></button>
                    </div>
                  </div>
                  <DeckMix counts={roleCounts(seats)} />
                  <label className="field">
                    <span>Card set</span>
                    <span className="select-wrap">
                      <select value={mode} onChange={(event) => setMode(event.target.value as DeckMode)}>
                        <option value="identities">2025 Treachery identities</option>
                        <option value="roles">Roles only</option>
                      </select>
                      <ChevronDown size={17} aria-hidden="true" />
                    </span>
                  </label>
                </>}
                <NameField />
                {error && <p className="error" role="alert">{error}</p>}
                <button className="button primary" disabled={Boolean(busy)}>{busy ? "Opening table…" : joining ? "Take a seat" : "Create room"}</button>
              </form>
            )}
            <div className="panel-footer">
              {joining ? <a href="./">Create a different room</a> : (
                <button className="text-button" type="button" onClick={() => joinDialog.current?.showModal()}>Join with a room code</button>
              )}
              {!joining && recent && <a href={"?room=" + recent}>Reopen your room</a>}
            </div>
          </section>
        </main>
      ) : (
        <main className="table-main">
          <div className="table-heading">
            <div>
              <p className="room-meta"><span className="room-code-small">{room.code}</span><span>Round {room.round}</span></p>
              <h1>{room.stage === "lobby" ? "Your table" : "Your identity"}</h1>
              <p>{room.stage === "lobby" ? (isHost ? "Send the same invite to everyone in your pod." : "Stay here while the host gathers the table.") :
                own?.card ? "Your card is face up for everyone at the table." : "Peek in private. Unveil when the game calls for it."}</p>
            </div>
            {room.stage === "lobby" && <span className="lobby-status"><span />{room.players.length} of {room.seats} seated</span>}
          </div>
          {offline && <p className="error" role="status">Reconnecting to the table…</p>}
          <div className="table-grid">
            <section className="identity-panel panel" aria-label={room.stage === "lobby" ? "Room invite and deal controls" : "Your identity card"}>
              {room.stage === "lobby" ? <>
                <div className="lobby-card-wall"><CardDisplay card={null} visibleToTable={false} /></div>
                <div className="lobby-controls">
                  {isHost ? <>
                    <label className="field invite-field"><span>Invite link</span>
                      <input aria-label="Invite link" value={inviteUrl(room.code)} ref={linkField} readOnly onFocus={(event) => event.target.select()} />
                    </label>
                    <div className="share-controls">
                      <button className="button secondary" onClick={copyInvite}>{copied ? <Check size={17} /> : <Copy size={17} />}
                        {copied ? "Copied" : "Copy invite"}</button>
                      {canShare && <button className="button secondary" onClick={shareInvite}><Share2 size={17} /> Share</button>}
                    </div>
                    <button className="button primary" onClick={() => act("deal")} disabled={remaining > 0 || Boolean(busy)}>
                      <Layers size={18} />{busy === "deal" ? "Dealing…" : "Deal cards"}
                    </button>
                    <p className="hint">{remaining > 0 ? "Waiting for " + remaining + (remaining === 1 ? " more player." : " more players.") : "Everyone is seated. Ready to deal."}</p>
                  </> : <p className="guest-wait"><LockKeyhole size={17} /> Waiting for the host to deal.</p>}
                </div>
              </> : (
                <IdentityView card={shownCard} visibleToTable={Boolean(own?.card)} busy={busy}
                  onPeek={() => shownCard ? setPrivateCard(null) : act("peek")} onUnveil={() => ask("unveil")} />
              )}
              {error && <p className="error in-panel" role="alert">{error}</p>}
            </section>
            <section className="roster panel" aria-labelledby="roster-title">
              {leader && <div className="leader-banner">
                <span className="leader-crest"><Crown size={24} strokeWidth={1.5} /></span>
                <div><strong>{leader.name} is the Leader</strong><p>{leader.card?.oracle ? leader.card.title + " · Takes the first turn" : "Takes the first turn"}</p></div>
              </div>}
              <div className="roster-title"><h2 id="roster-title">Players</h2>
                <span>{room.players.length}/{room.seats}</span>
              </div>
              <ul className="seat-list">
                {room.players.map((player) => <SeatRow key={player.id} room={room} player={player}
                  allowRemove={room.stage === "lobby" && isHost && player.id !== room.self}
                  onRemove={() => ask("remove", player)} />)}
                {Array.from({ length: remaining }, (_, index) => (
                  <li key={"empty-" + index} className="seat empty-seat"><span className="seat-mark" /><span>Open seat</span></li>
                ))}
              </ul>
              {room.stage === "lobby" ? <div className="roster-deck"><DeckMix counts={room.counts} /></div>
                : isHost && <button type="button" className="text-button next-round" disabled={Boolean(busy)} onClick={() => ask("rematch")}>Open next round</button>}
            </section>
          </div>
        </main>
      )}

      <Dialog label="How to play" dialogRef={howTo}>
        <ol className="how-to">
          <li>Create a room, then share its invite with your pod. Everyone joins from their own phone.</li>
          <li>Choose your Commander decks before the host deals. The Leader starts face up and takes the first turn.</li>
          <li>Use <strong>Peek privately</strong> to read your own card. When it’s time to turn it face up, tap <strong>Unveil to table</strong>.</li>
          <li>In the 2025 set, open <strong>Card &amp; abilities</strong> for the card’s text and unveil cost. Resolve card effects at the table.</li>
        </ol>
        <a className="button secondary" href={RULES_URL} target="_blank" rel="noreferrer">Treachery rules <ExternalLink size={15} /></a>
      </Dialog>
      <Dialog label="Join a room" dialogRef={joinDialog}>
        <form className="setup-form" onSubmit={joinByCode}>
          <label className="field"><span>Room code</span><input name="code" autoCapitalize="characters" autoComplete="off"
            maxLength={12} onInput={(event) => event.currentTarget.setCustomValidity("")} placeholder="XXXXXXXX" required /></label>
          <button className="button primary">Continue</button>
        </form>
      </Dialog>
      <Dialog label={confirmation.title} dialogRef={confirmDialog}>
        <p>{confirmation.detail}</p>
        <div className="dialog-actions">
          <button className="button secondary" onClick={() => confirmDialog.current?.close()}>Cancel</button>
          <button className="button primary" disabled={Boolean(busy)} onClick={() => {
            confirmDialog.current?.close();
            if (confirm) void act(confirm.action, confirm.player?.id);
          }}>{confirmation.button}</button>
        </div>
      </Dialog>
    </div>
  );
}
