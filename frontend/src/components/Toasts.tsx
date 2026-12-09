// Small messages at the bottom right. Confirmations fade after a few seconds; errors stay until dismissed.
import { CircleAlert, CircleCheck, X } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import styles from "./Toasts.module.css";

type Kind = "success" | "error";
interface Toast {
  id: number;
  kind: Kind;
  message: string;
}

interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const show = useCallback(
    (kind: Kind, message: string) => {
      const id = nextId.current++;
      setToasts((list) => [...list.filter((t) => !(t.kind === kind && t.message === message)), { id, kind, message }]);
      if (kind === "success") window.setTimeout(() => dismiss(id), 4000);
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({ success: (m) => show("success", m), error: (m) => show("error", m) }),
    [show],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className={styles.region}>
        <div role="status" aria-live="polite" style={{ display: "contents" }}>
          {toasts
            .filter((t) => t.kind === "success")
            .map((t) => (
              <ToastView key={t.id} toast={t} onDismiss={dismiss} />
            ))}
        </div>
        <div role="alert" aria-live="assertive" style={{ display: "contents" }}>
          {toasts
            .filter((t) => t.kind === "error")
            .map((t) => (
              <ToastView key={t.id} toast={t} onDismiss={dismiss} />
            ))}
        </div>
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  const Icon = toast.kind === "success" ? CircleCheck : CircleAlert;
  return (
    <div className={`${styles.toast} ${styles[toast.kind]}`} data-testid={`toast-${toast.kind}`}>
      <Icon size={18} className={styles.icon} aria-hidden="true" />
      <span className={styles.text}>{toast.message}</span>
      <button type="button" className={styles.close} onClick={() => onDismiss(toast.id)} aria-label="Dismiss message">
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast needs a ToastProvider");
  return api;
}
