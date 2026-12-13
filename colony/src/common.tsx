import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { icons, names } from "../game/catalog.ts";

export function Art({ id }: { id: string }) {
  const n = icons[id];
  return (
    <span
      aria-hidden="true"
      className={"art art-" + n}
      style={{
        backgroundPosition:
          ((n % 4) * 100) / 3 + "% " + (Math.floor(n / 4) * 100) / 3 + "%",
      }}
    />
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <div className="dialogTitle">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
export function unitName(key: string, n: number) {
  if (key === "larva") return n === 1 ? "larva" : "larvae";
  if (key === "meat" || key === "energy" || key === "territory")
    return names[key].toLowerCase();
  return names[key].toLowerCase() + (n === 1 ? "" : "s");
}
