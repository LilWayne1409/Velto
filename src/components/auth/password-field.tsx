"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import styles from "./auth.module.css";

export function PasswordField({ id, autoComplete, maxLength, hint }: {
  id: string;
  autoComplete: "current-password" | "new-password";
  maxLength?: number;
  hint?: string;
}) {
  const [visible, setVisible] = useState(false);
  return <div>
    <label htmlFor={id} className={styles.label}>Passwort</label>
    <div className="relative">
      <input id={id} name="password" type={visible ? "text" : "password"} required minLength={8} maxLength={maxLength} autoComplete={autoComplete} aria-describedby={hint ? `${id}-hint` : undefined} className={`${styles.input} ${styles.passwordInput}`} />
      <button type="button" className={styles.passwordToggle} onClick={() => setVisible((current) => !current)} aria-label={visible ? "Passwort verbergen" : "Passwort anzeigen"} aria-pressed={visible}>
        {visible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
      </button>
    </div>
    {hint && <p id={`${id}-hint`} className="mt-2 text-xs leading-5 text-[#526b72]">{hint}</p>}
  </div>;
}
