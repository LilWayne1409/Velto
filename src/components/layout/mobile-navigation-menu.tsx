"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export function MobileNavigationMenu({ children }: { children: React.ReactNode }) {
  const menuRef = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (menuRef.current) menuRef.current.open = false;
  }, [pathname]);

  return (
    <details
      ref={menuRef}
      className="group relative"
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("nav a")) {
          event.currentTarget.open = false;
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
          event.stopPropagation();
        }
      }}
    >
      {children}
    </details>
  );
}
