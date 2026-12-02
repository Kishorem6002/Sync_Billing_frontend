import { createContext, useContext } from "react";

export interface FieldContextValue {
  controlId: string;
  hintId?: string;
  errorId?: string;
  invalid: boolean;
  required: boolean;
}

export const FieldContext = createContext<FieldContextValue | null>(null);

interface ControlAria {
  id?: string;
  required?: boolean;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false" | "grammar" | "spelling";
}

/**
 * Merges a control's own props with the surrounding <Field>: id, required, aria-invalid and
 * aria-describedby (hint first, then error). Works without a Field too.
 */
export function useFieldControl<P extends ControlAria>(props: P & { invalid?: boolean }): Omit<P, "invalid"> {
  const field = useContext(FieldContext);
  const { invalid: ownInvalid, ...rest } = props;
  const invalid = ownInvalid ?? field?.invalid ?? false;
  const describedBy = [props["aria-describedby"], field?.hintId, field?.errorId].filter(Boolean).join(" ") || undefined;
  return {
    ...rest,
    id: props.id ?? field?.controlId,
    required: props.required ?? field?.required,
    "aria-describedby": describedBy,
    "aria-invalid": invalid || undefined,
  } as Omit<P, "invalid">;
}
