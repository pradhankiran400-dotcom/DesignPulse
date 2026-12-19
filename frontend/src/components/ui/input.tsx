import * as React from "react";
import { cn } from "@/lib/utils";

const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => (
  <input
    type={type}
    ref={ref}
    className={cn(
      "flex h-9 w-full rounded-md border border-[#DCD8D0] bg-[#F5F3EE] px-3 py-1.5 text-sm text-[#141413] transition-colors duration-150 placeholder:text-[#7C7870] focus-visible:border-[#141413] focus-visible:bg-[#FDFCFA] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";

export { Input };
