"use client";

import { Button } from "@/components/ui/button";

export function PrintWorkReportButton() {
  return (
    <Button type="button" variant="secondary" onClick={() => window.print()}>
      Drucken / als PDF speichern
    </Button>
  );
}
