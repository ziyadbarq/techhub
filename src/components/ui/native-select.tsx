import * as React from "react";

import { cn } from "@/lib/utils";

const NativeSelect = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, style, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "border-input bg-card input-recessed placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 h-9 w-full min-w-0 appearance-none rounded-md border bg-[length:16px_16px] bg-[right_10px_center] bg-no-repeat py-1 pr-9 pl-3 text-sm transition-[color,box-shadow,border-color] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50",
      className,
    )}
    style={{ backgroundImage: "var(--select-chevron)", ...style }}
    {...props}
  >
    {children}
  </select>
));
NativeSelect.displayName = "NativeSelect";

export { NativeSelect };
