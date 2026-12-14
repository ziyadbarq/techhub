import type { ReactNode } from "react";

export function FieldLabel({
  children,
  required,
  helper,
}: {
  children: ReactNode;
  required?: boolean;
  helper?: ReactNode;
}) {
  return (
    <label className="block text-sm font-medium">
      <span>
        {children}
        {required ? <span className="text-destructive"> *</span> : null}
      </span>
      {helper ? (
        <span className="text-muted-foreground mt-1 block text-xs font-normal">
          {helper}
        </span>
      ) : null}
    </label>
  );
}
