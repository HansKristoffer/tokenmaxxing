import { DESKS } from "@tokenmaxxing/core/desks.ts";
import { compact, plural } from "@tokenmaxxing/core/format.ts";
import { itemById } from "@tokenmaxxing/core/shop.ts";
import { HOUSE_TOP, houseSeats, houseTierName, nextTierAt, topEach } from "@tokenmaxxing/core/world.ts";
import type { WalletLine } from "@tokenmaxxing/server/registry";
import { sumBy, typedSwitch } from "hanzio";
import { useEffect, useState } from "react";
import { refreshMe, town } from "../net.ts";
import { hud, useHud } from "../store.ts";
import { coins } from "./format.ts";
import { TakeMeThere } from "./ShopDirectory.tsx";
import { Modal, Pills, useLoad, useRun } from "./ui.tsx";

export function CompanyPanel() {
  const me = useHud((s) => s.me);
  const { error, run: call } = useRun();
  // Every change here shows in `me`.
  const run = (fn: () => Promise<unknown>) =>
    call(async () => {
      await fn();
      await refreshMe();
    });
  const co = me?.company;
  const branding = co?.branding;
  const [tab, setTab] = useState<"home" | "members" | "settings">("home");
  // Reading a website takes a little while; keep the panel current until it's done.
  useEffect(() => {
    if (branding !== "working") return;
    const timer = setInterval(() => void refreshMe(), 3000);
    return () => clearInterval(timer);
  }, [branding]);

  if (!me) return <Modal title="Company">Loading…</Modal>;
  if (!co) {
    return (
      <Modal title="🏢 Pick a company">
        <p className="muted">
          Companies get a house in town. Members sleep there, work at its desks while their agents run, and
          share a private chat inside. You can also freelance for now and sleep at the Inn.
        </p>
        <CompanyForm
          label="Start a company"
          placeholder="Company name"
          onSubmit={(name) => run(() => town.createCompany(name))()}
        />
        <p className="muted small">
          The town finds you a spot and builds the house. It grows with your tokens.
        </p>
        <h3>Or ask to join one</h3>
        {me.application && (
          <p className="applied">
            Waiting for <strong>{me.application.name}</strong> to answer.{" "}
            <button type="button" className="link" onClick={run(() => town.withdraw())}>
              Withdraw
            </button>
          </p>
        )}
        <Listings
          applied={me.application?.companyId ?? null}
          onApply={(id) => void run(() => town.apply(id))()}
        />
        {error && <p className="error">{error}</p>}
      </Modal>
    );
  }

  const next = nextTierAt(co.tier);
  const each = topEach(co.topTokens30d, co.members.length);
  const tabs = [
    ["home", "Overview"],
    ["members", co.applicants.length > 0 ? `Members · ${co.applicants.length} asking` : "Members"],
    ["settings", "Settings"],
  ] as const;
  return (
    <Modal title={`🏢 ${co.name}`}>
      <Pills value={tab} options={tabs} onChange={setTab} />
      {tab === "home" && (
        <>
          <div
            className="co-tier"
            title={`Your house is built by your ${HOUSE_TOP} heaviest users, so people who rarely use AI don't drag it down.`}
          >
            <p>
              <strong>{houseTierName(co.tier)}</strong>
              <span className="muted small">
                {" "}
                · top {houseSeats(co.members.length)} average {compact(each)} tokens, 30 days
              </span>
            </p>
            {next !== null && (
              <>
                <span className="co-progress">
                  <span style={{ width: `${Math.min(100, (each / next) * 100)}%` }} />
                </span>
                <span className="muted small">Next house at {compact(next)} each</span>
              </>
            )}
          </div>
          <p className="wallet" title="Every coin you earn from tokens, the company gets one too.">
            <strong>{coins(co.wallet)}</strong> <span className="muted small">company wallet</span>
          </p>
          <p className="company-actions">
            <button type="button" onClick={() => hud.set({ panel: { kind: "companyShop" } })}>
              🛋 Storeroom{co.stored.length > 0 && ` · ${sumBy(co.stored, "count")}`}
            </button>
            {co.isOwner && <TakeMeThere shop="furniture" label="🛒 Order" />}
            <button type="button" onClick={() => hud.set({ panel: { kind: "merch", companyId: co.id } })}>
              👕 Merch
            </button>
            <button type="button" onClick={() => hud.set({ panel: { kind: "desk" } })}>
              🖥 My desk
            </button>
          </p>
          {co.log.length > 0 && (
            <>
              <h3>Recent</h3>
              <ul className="members wallet-log">
                {grouped(co.log)
                  .slice(0, 4)
                  .map(({ line: l, times, amount }) => (
                    <li key={`${l.kind}${l.at}${l.ref}${l.name}`}>
                      <span>
                        {walletLine(l)}
                        {times > 1 && <span className="muted"> ×{times}</span>}
                      </span>
                      <span className={amount < 0 ? "muted" : "good"}>
                        {amount > 0 ? "+" : "−"}
                        {Math.abs(amount).toLocaleString()}
                      </span>
                    </li>
                  ))}
              </ul>
            </>
          )}
        </>
      )}
      {tab === "members" && (
        <>
          {co.isOwner && co.applicants.length > 0 && (
            <>
              <h3>Asking to join</h3>
              <ul className="members">
                {co.applicants.map((a) => (
                  <li key={a.userId}>
                    <span>
                      {a.name} <small className="muted">Lv{a.level}</small>
                    </span>
                    <span className="answer">
                      <button type="button" className="primary" onClick={run(() => town.approve(a.userId))}>
                        Accept
                      </button>
                      <button type="button" onClick={run(() => town.decline(a.userId))}>
                        Decline
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
              <h3>Members</h3>
            </>
          )}
          <ul className="members">
            {co.members.map((m) => (
              <li key={m.userId}>
                <span>
                  {m.name}
                  {m.isOwner && <small className="muted"> owner</small>}
                </span>
                {co.isOwner && m.userId !== me.userId && (
                  <button type="button" className="link" onClick={run(() => town.kick(m.userId))}>
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {tab === "settings" && (
        <>
          <p className="muted small">
            {co.website ? (
              <>
                <a href={`https://${co.website}`} target="_blank" rel="noreferrer noopener">
                  {co.website}
                </a>{" "}
                is on your sign. {brandingNote(co.branding)}
              </>
            ) : (
              "Add your website: it goes on your sign, and your house gets your brand's colours and logo."
            )}
          </p>
          {co.isOwner && (
            <>
              <CompanyForm
                label={co.website ? "Change website" : "Set website"}
                placeholder={co.website ?? "acme.com"}
                maxLength={256}
                onSubmit={(url) => run(() => town.setWebsite(url))()}
              />
              <CompanyForm
                label="Rename"
                placeholder={co.name}
                onSubmit={(name) => run(() => town.renameCompany(name))()}
              />
            </>
          )}
          <button type="button" className="danger" onClick={run(() => town.leaveCompany())}>
            Leave {co.name}
          </button>
        </>
      )}
      {error && <p className="error">{error}</p>}
    </Modal>
  );
}

/** Runs of the same move by the same person (four chairs bought in a row) as one line. */
function grouped(log: readonly WalletLine[]): { line: WalletLine; times: number; amount: number }[] {
  const out: { line: WalletLine; times: number; amount: number }[] = [];
  for (const l of log) {
    const last = out.at(-1);
    // A match is the company's 1:1 match of a day's coins, so each day keeps its own line.
    const isSameMove =
      last !== undefined &&
      l.kind !== "match" &&
      last.line.kind === l.kind &&
      last.line.ref === l.ref &&
      last.line.name === l.name;

    if (isSameMove) {
      last.times++;
      last.amount += l.amount;
    } else {
      out.push({ line: l, times: 1, amount: l.amount });
    }
  }
  return out;
}

/** One move of the wallet, in words: "ada's tokens", "bo bought a Beanbag". */
function walletLine(l: WalletLine): string {
  const who = l.name ?? "Someone";
  return typedSwitch(l.kind, {
    match: () => `⚡ ${who}'s tokens, matched`,
    merch: () => `👕 ${who} bought merch (${itemById(l.ref)?.name.toLowerCase() ?? "?"})`,
    desk: () => `🖥 ${who} upgraded the desks (${DESKS.find((d) => d.id === l.ref)?.name ?? "?"})`,
    furniture: () => `🛋 ${who} bought a ${itemById(l.ref)?.name ?? "piece"}`,
    car: () => `🚗 ${who} bought a ${itemById(l.ref)?.name ?? "car"}`,
    admin: () => "🛠 Town admin",
  });
}

function CompanyForm({
  label,
  placeholder,
  maxLength = 32,
  onSubmit,
}: {
  label: string;
  placeholder: string;
  maxLength?: number;
  onSubmit: (v: string) => void;
}) {
  const [value, setValue] = useState("");
  return (
    <form
      className="inline-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) onSubmit(value.trim());
      }}
    >
      <label>
        {label}
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
        />
      </label>
      <button type="submit">{label.split(" ")[0]}</button>
    </form>
  );
}

/** What the house is doing with the website's colours and logo, or nothing. */
function brandingNote(branding: string | null | undefined): string {
  if (branding === "working") return "Painting your house in its colours…";
  if (branding === "failed") return "Couldn't read its colours and logo; the house keeps its own.";
  return "";
}

/** Every company in town, busiest first, with a button to ask to join. */
function Listings({ applied, onApply }: { applied: number | null; onApply: (id: number) => void }) {
  const { data, error } = useLoad(() => town.listings(), []);
  const list = error ? [] : data;
  if (!list) return <p className="muted small">Loading…</p>;
  if (list.length === 0) return <p className="muted small">No companies yet: start the first one.</p>;
  return (
    <ul className="listings">
      {list.map((c) => (
        <li key={c.id}>
          <span>
            <strong>{c.name}</strong>
            {c.website && <span className="muted"> · {c.website}</span>}
            <br />
            <small className="muted">
              {houseTierName(c.tier)} · {plural(c.members, "member")} ·{" "}
              {compact(topEach(c.topTokens30d, c.members))} each for its top {houseSeats(c.members)} in 30
              days
            </small>
          </span>
          {applied === c.id ? (
            <span className="muted small">Asked ✓</span>
          ) : c.full ? (
            <span className="muted small">Full</span>
          ) : (
            <button type="button" onClick={() => onApply(c.id)}>
              Apply
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
