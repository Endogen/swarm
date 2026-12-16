import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { t } from "./i18n.ts";

const resourceArt: Record<string, string> = {
  metabolism: "meat",
  incubation: "larva",
};

export function Art({ id }: { id: string }) {
  return (
    <img
      alt=""
      className="art"
      src={`${import.meta.env.BASE_URL}art/${resourceArt[id] ?? id}.webp`}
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
