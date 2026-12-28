import { signKind } from "./places.ts";

/** The plate a street has on its corner. A new name is a new plate (`key`), and it turns over on its hinge. */
export function StreetSign({ name, small }: { name: string; small?: boolean }) {
  return (
    <span key={name} className={`street-sign ${signKind(name)}${small ? " small-sign" : ""}`} role="status">
      <span>{name.charAt(0).toUpperCase() + name.slice(1)}</span>
    </span>
  );
}
