import { CASES } from "@tokenmaxxing/core/cases.ts";
import { SHOP_ROOM } from "@tokenmaxxing/core/shoprooms.ts";
import { town } from "../net.ts";
import { useHud } from "../store.ts";
import { coins } from "./format.ts";
import { Modal, useLoad } from "./ui.tsx";

/** Refetched on each visit, including after returning from a case opening. */
export function CaseLeaderboard() {
  const inShop = useHud((s) => s.room === SHOP_ROOM.natmarked);
  const me = useHud((s) => s.me);
  const { data: leaders, error, reload } = useLoad(() => (inShop ? town.caseLeaderboard() : null), [inShop]);

  if (!inShop) {
    return (
      <Modal title="Case leaderboard">
        Visit Natmarked and click the board beside the entrance to see the leaderboard.
      </Modal>
    );
  }

  return (
    <Modal title="Natmarked · Case leaderboard" wide="xl">
      <section aria-label="Case leaderboard" aria-busy={!leaders && !error}>
        <div className="cshop-board-heading">
          <p className="muted small">
            All time, top 100 by coins spent on keys, then by cases opened. Rewards you sold or traded still
            count.
          </p>
          <button type="button" disabled={!leaders && !error} onClick={reload}>
            {error ? "Try again" : "Refresh"}
          </button>
        </div>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : !leaders ? (
          <p className="muted" role="status">
            Loading case leaderboard…
          </p>
        ) : leaders.length === 0 ? (
          <p className="muted">No cases opened yet. The first opening starts the board.</p>
        ) : (
          // biome-ignore lint/a11y/noNoninteractiveTabindex: the overflowing table must be keyboard-scrollable.
          <section className="cshop-board-scroll" aria-label="Case spending and openings" tabIndex={0}>
            <table className="cshop-board-table">
              <thead>
                <tr>
                  <th scope="col">Rank</th>
                  <th scope="col">Player</th>
                  <th scope="col">Coins spent</th>
                  <th scope="col">Total opened</th>
                  {CASES.map((def) => (
                    <th scope="col" key={def.id}>
                      {def.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {leaders.map((row, index) => (
                  <tr key={row.userId} className={row.userId === me?.userId ? "is-me" : undefined}>
                    <td>{index + 1}</td>
                    <th scope="row">
                      <span className="cshop-board-name">{row.name}</span>
                      {row.userId === me?.userId && <span className="muted small"> (you)</span>}
                    </th>
                    <td>{coins(row.spent)}</td>
                    <td>{row.opened.toLocaleString()}</td>
                    {CASES.map((def) => (
                      <td key={def.id}>{(row.cases[def.id] ?? 0).toLocaleString()}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </section>
    </Modal>
  );
}
