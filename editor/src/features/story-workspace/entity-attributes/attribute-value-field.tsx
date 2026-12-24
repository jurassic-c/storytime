import { Label } from "@/components/ui/label";

export type AttributeValueType = "string" | "integer" | "number" | "boolean";

type AttributeValueFieldProps = {
  definitionLabel: string;
  valueType: AttributeValueType;
  value: string | number | boolean | undefined;
  inputId: string;
  integerError?: string | null;
  onChange: (next: string | number | boolean | undefined) => void;
};

export function AttributeValueField({
  definitionLabel,
  valueType,
  value,
  inputId,
  integerError,
  onChange,
}: AttributeValueFieldProps) {
  if (valueType === "boolean") {
    const selected =
      value === undefined ? "unset" : value === true ? "yes" : "no";
    return (
      <div className="space-y-2">
        <Label htmlFor={inputId}>{definitionLabel}</Label>
        <select
          id={inputId}
          className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ${
            selected === "unset" ? "attr-boolean-unset text-muted-foreground" : ""
          }`}
          value={selected}
          onChange={(event) => {
            const next = event.target.value;
            if (next === "unset") {
              onChange(undefined);
            } else if (next === "yes") {
              onChange(true);
            } else {
              onChange(false);
            }
          }}
        >
          <option value="unset">Not set</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
        <p className="text-xs text-muted-foreground">
          Omitted from play start until you choose Yes or No.
        </p>
      </div>
    );
  }

  if (valueType === "integer") {
    const display = value === undefined ? "" : String(value);
    return (
      <div className="space-y-2">
        <Label htmlFor={inputId}>{definitionLabel}</Label>
        <input
          id={inputId}
          type="number"
          step={1}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={display}
          placeholder="Not set"
          onChange={(event) => {
            const raw = event.target.value;
            if (!raw.length) {
              onChange(undefined);
              return;
            }
            const parsed = Number(raw);
            if (!Number.isInteger(parsed)) {
              onChange(undefined);
              return;
            }
            onChange(parsed);
          }}
        />
        {integerError ? (
          <p className="text-xs text-destructive">{integerError}</p>
        ) : null}
      </div>
    );
  }

  if (valueType === "number") {
    const display = value === undefined ? "" : String(value);
    return (
      <div className="space-y-2">
        <Label htmlFor={inputId}>{definitionLabel}</Label>
        <input
          id={inputId}
          type="number"
          step="any"
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={display}
          placeholder="Not set"
          onChange={(event) => {
            const raw = event.target.value;
            if (!raw.length) {
              onChange(undefined);
              return;
            }
            const parsed = Number(raw);
            if (!Number.isFinite(parsed)) {
              onChange(undefined);
              return;
            }
            onChange(parsed);
          }}
        />
      </div>
    );
  }

  const display = value === undefined ? "" : String(value);
  return (
    <div className="space-y-2">
      <Label htmlFor={inputId}>{definitionLabel}</Label>
      <input
        id={inputId}
        type="text"
        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        value={display}
        placeholder="Not set"
        onChange={(event) => {
          const raw = event.target.value;
          onChange(raw.length ? raw : undefined);
        }}
      />
    </div>
  );
}