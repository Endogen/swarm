import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { icons } from "../game/catalog.ts";
import { t } from "./i18n.ts";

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
          <button
            className="icon"
            aria-label={t("dialog.close")}
            onClick={close}
          >
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
