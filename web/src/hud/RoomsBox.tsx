import { memberRoomOf, ownerOfOffice, type RoomId } from "@tokenmaxxing/core/world.ts";
import { useEffect, useState } from "react";
import { travel } from "../game/send.ts";
import { roomName, self, world } from "../game/world.ts";
import { conn, town } from "../net.ts";
import { useHud } from "../store.ts";
import { CornerCard } from "./CornerCard.tsx";

/** Rooms shown before "+N more". */
const SHOWN = 5;

/**
 * Under the games: every room with someone in it, busiest first, and how many. A click takes you there at once,
 * without walking (`goTo`): any room but another company's house or common room, which are for its members.
 */
export function RoomsBox() {
  const occupancy = useHud((s) => s.occupancy);
  const here = useHud((s) => s.room);
  const [all, setAll] = useState(false);
  const owners = useOfficeOwners(occupancy);
  const mine = self()?.info.companyId ?? null;
  const rooms = (Object.entries(occupancy) as [RoomId, number][])
    .filter(([, n]) => n > 0)
    .sort(([a, n], [b, m]) => m - n || a.localeCompare(b));
  if (rooms.length === 0) return null;
  const name = (room: RoomId) => {
    const owner = ownerOfOffice(room);
    if (owner === null) return roomName(room);
    return owner === world.selfId ? "Your office" : `${owners.get(owner) ?? "Someone"}'s office`;
  };
  const shown = all ? rooms : rooms.slice(0, SHOWN);
  return (
    <CornerCard
      id="rooms"
      className="games-box rooms-box"
      label="Where people are"
      title="Rooms"
      note={<small>{rooms.reduce((n, [, m]) => n + m, 0)} online</small>}
    >
      <ul>
        {shown.map(([room, n]) => {
          const house = memberRoomOf(room);
          const closed = house !== null && house !== mine;
          const label = name(room);
          return (
            <li key={room}>
              <button
                type="button"
                className={room === here ? "who link here" : "who link"}
                disabled={room === here || closed}
                title={room === here ? "You're here" : closed ? "For its members" : `Go to ${label}`}
                onClick={() => travel(conn.goTo(room))}
              >
                {label}
              </button>
              <small className="muted">{n}</small>
            </li>
          );
        })}
        {rooms.length > SHOWN && (
          <li>
            <button type="button" className="link muted small" onClick={() => setAll(!all)}>
              {all ? "Fewer" : `+${rooms.length - SHOWN} more`}
            </button>
          </li>
        )}
      </ul>
    </CornerCard>
  );
}

/** Office owners' names for the offices people are in, fetched again when one shows up that isn't known yet. */
function useOfficeOwners(occupancy: Partial<Record<RoomId, number>>): Map<number, string> {
  const [names, setNames] = useState(() => new Map<number, string>());
  // The ones not known, as a string: a new one asks again, also while the server leaves another out.
  const unknown = Object.keys(occupancy)
    .map((r) => ownerOfOffice(r as RoomId))
    .filter((owner) => owner !== null && owner !== world.selfId && !names.has(owner))
    .sort()
    .join();
  useEffect(() => {
    if (!unknown) return;
    let live = true;
    void town.openOffices().then(
      (rows) => live && setNames((was) => new Map([...was, ...rows.map((r) => [r.id, r.name] as const)])),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [unknown]);
  return names;
}
