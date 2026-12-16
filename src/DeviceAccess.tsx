import { useEffect, useState } from "react";
import { KeyRound, LogIn, LogOut } from "lucide-react";
import { deviceCodeLifetimeMs } from "../game/protocol.ts";
import { request, RequestError } from "./session.ts";
import { t } from "./i18n.ts";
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

function SignIn({
  submit,
  cancel,
  disabled,
}: {
  submit: (code: string) => void;
  cancel: () => void;
  disabled: boolean;
}) {
  return (
    <form
      className="savePreview"
      onSubmit={(event) => {
        event.preventDefault();
        submit(String(new FormData(event.currentTarget).get("code")));
      }}
    >
      <label htmlFor="device-code">{t("device.label")}</label>
      <input
        id="device-code"
        name="code"
        autoFocus
        autoComplete="one-time-code"
        spellCheck={false}
        autoCapitalize="characters"
        required
        maxLength={32}
        placeholder="XXXX-XXXX-XXXX"
      />
      <p>{t("device.enterHint")}</p>
      <div className="saveButtons">
        <button type="button" disabled={disabled} onClick={cancel}>
          {t("backup.cancel")}
        </button>
        <button type="submit" className="primary" disabled={disabled}>
          {t("device.signin")}
        </button>
      </div>
    </form>
  );
}

function DeviceActions({
  linked,
  disabled,
  devices,
}: {
  linked: boolean;
  disabled: boolean;
  devices: ReturnType<typeof useDevices>;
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
      {panel === "enter" ? (
        <SignIn
          disabled={disabled}
          submit={(value) => run("signin", value)}
          cancel={cancel}
        />
      ) : panel === "confirm" ? (
        <div className="savePreview">
          <p>{t(linked ? "device.leave" : "device.revokeHint")}</p>
          <div className="saveButtons">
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
        </div>
      ) : (
        <DeviceActions linked={linked} disabled={disabled} devices={devices} />
      )}
      {error && <p role="alert">{t(error)}</p>}
    </div>
  );
}
