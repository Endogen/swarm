import { useEffect, useRef, useState } from "react";
import {
  CircleAlert,
  KeyRound,
  LogIn,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { deviceCodeLifetimeMs } from "../game/protocol.ts";
import { request, RequestError } from "./session.ts";
import { rich, t } from "./i18n.ts";
import { Modal } from "./common.tsx";
import type { Key } from "./locales/en.ts";

type Operation = "code" | "signin" | "signout" | "revoke";
type Panel = "enter" | "confirm" | "revoked";

function useDevices(playerId: string) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Key>();
  const [panel, setPanel] = useState<Panel>();
  const [code, setCode] = useState("");
  useEffect(() => {
    if (!code) return;
    const timeout = setTimeout(() => setCode(""), deviceCodeLifetimeMs);
    return () => clearTimeout(timeout);
  }, [code]);
  function show(next?: Panel) {
    setError(undefined);
    setPanel(next);
  }
  async function run(operation: Operation, input?: string) {
    setPending(true);
    setError(undefined);
    try {
      const result = await request("devices/" + operation, {
        playerId,
        code: input,
      });
      if (operation === "code") {
        show();
        setCode(result.code);
      } else if (operation === "revoke") {
        setCode("");
        show("revoked");
      } else {
        // A new identity needs a fresh snapshot, rank and polling cycle.
        location.reload();
      }
    } catch (e) {
      setError(e instanceof RequestError ? e.key : "error.connection");
    } finally {
      setPending(false);
    }
  }
  return { pending, error, panel, show, code, run };
}

type Props = { playerId: string; linked: boolean; busy: boolean };

type DeviceState = ReturnType<typeof useDevices>;

function SignIn({
  devices,
  disabled,
}: {
  devices: DeviceState;
  disabled: boolean;
}) {
  const { show, run, error, pending } = devices;
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
  }, []);
  const cancel = () => {
    if (!pending) show();
  };
  return (
    <Modal title={t("device.title")} close={cancel}>
      <form
        className="deviceSignIn"
        onSubmit={(event) => {
          event.preventDefault();
          void run(
            "signin",
            String(new FormData(event.currentTarget).get("code")),
          );
        }}
      >
        <p id="device-hint">
          {rich("device.enterHint", {
            path: (
              <b>
                {t("header.settings")} → {t("device.create")}
              </b>
            ),
          })}
        </p>
        <label htmlFor="device-code">{t("device.label")}</label>
        <input
          ref={input}
          id="device-code"
          name="code"
          aria-invalid={error === "device.invalid"}
          aria-describedby={error ? "device-hint device-error" : "device-hint"}
          onChange={() => show("enter")}
          readOnly={pending}
          autoComplete="one-time-code"
          spellCheck={false}
          autoCapitalize="characters"
          required
          maxLength={32}
          placeholder="XXXX-XXXX-XXXX"
        />
        {error && (
          <p id="device-error" role="alert">
            <CircleAlert aria-hidden="true" />
            {t(error)}
          </p>
        )}
        <p className="deviceNote">
          <ShieldCheck aria-hidden="true" />
          {t("device.keep")}
        </p>
        <div className="deviceButtons">
          <button type="button" disabled={pending} onClick={cancel}>
            {t("backup.cancel")}
          </button>
          <button type="submit" className="primary" disabled={disabled}>
            <LogIn aria-hidden="true" />
            {t("device.signin")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DeviceActions({
  linked,
  disabled,
  devices,
}: {
  linked: boolean;
  disabled: boolean;
  devices: DeviceState;
}) {
  const { code, run, show, panel } = devices;
  return (
    <>
      <p>{t(linked ? "device.linked" : "device.hint")}</p>
      {code && (
        <div className="savePreview" role="status">
          <code>{code}</code>
          <p>{t("device.secret")}</p>
        </div>
      )}
      <div className="saveButtons">
        <button disabled={disabled} onClick={() => run("code")}>
          <KeyRound />
          {t(code ? "device.replace" : "device.create")}
        </button>
        {linked ? (
          <button disabled={disabled} onClick={() => show("confirm")}>
            <LogOut />
            {t("device.signout")}
          </button>
        ) : (
          <button disabled={disabled} onClick={() => show("enter")}>
            <LogIn />
            {t("device.enter")}
          </button>
        )}
      </div>
      {!linked && (
        <button
          className="revoke"
          disabled={disabled}
          onClick={() => show("confirm")}
        >
          {t("device.revoke")}
        </button>
      )}
      {panel === "revoked" && <p role="status">{t("device.revoked")}</p>}
    </>
  );
}

export function DeviceAccess({ playerId, linked, busy }: Props) {
  const devices = useDevices(playerId);
  const { pending, error, panel, show, run } = devices;
  const disabled = busy || pending;
  const cancel = () => show();
  return (
    <div className="saveTransfer devices">
      <h3 className="preferences">{t("device.title")}</h3>
      {panel === "confirm" ? (
        <>
          <p>{t(linked ? "device.leave" : "device.revokeHint")}</p>
          <div className="deviceButtons">
            <button autoFocus disabled={disabled} onClick={cancel}>
              {t("backup.cancel")}
            </button>
            <button
              className="primary"
              disabled={disabled}
              onClick={() => run(linked ? "signout" : "revoke")}
            >
              {t("device.confirm")}
            </button>
          </div>
        </>
      ) : (
        <DeviceActions linked={linked} disabled={disabled} devices={devices} />
      )}
      {panel === "enter" ? (
        <SignIn devices={devices} disabled={disabled} />
      ) : (
        error && <p role="alert">{t(error)}</p>
      )}
    </div>
  );
}
