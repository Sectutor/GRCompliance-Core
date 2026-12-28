import { Badge } from "@complianceos/ui/ui/badge";
import { FICTIONAL_LABEL } from "@/lib/demoFictionalLabel";

/** Display-only marker for demo template rows. It does not write or delete data. */
export function ExampleDataLabel() {
  return (
    <Badge
      variant="outline"
      data-testid="example-data-label"
      className="text-[10px] font-semibold uppercase tracking-wide"
    >
      {FICTIONAL_LABEL}
    </Badge>
  );
}
