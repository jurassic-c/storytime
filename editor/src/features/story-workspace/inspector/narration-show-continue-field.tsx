import { Label } from "@/components/ui/label";

type NarrationShowContinueFieldProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
};

export function NarrationShowContinueField({
  checked,
  onCheckedChange,
}: NarrationShowContinueFieldProps) {
  const inputId = "narration-show-continue";

  return (
    <div className="flex items-start gap-3">
      <input
        id={inputId}
        type="checkbox"
        className="mt-1 size-4 shrink-0 accent-primary"
        checked={checked}
        onChange={(event) => onCheckedChange(event.target.checked)}
        aria-label="Show Continue button"
      />
      <div className="space-y-1">
        <Label htmlFor={inputId} className="font-medium">
          Show Continue button
        </Label>
        <p className="text-sm text-muted-foreground">
          When on, playtest waits for Continue before leaving this narration beat.
        </p>
      </div>
    </div>
  );
}