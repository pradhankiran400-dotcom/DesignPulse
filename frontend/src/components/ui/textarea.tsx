import * as React from "react";
import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "flex min-h-[76px] w-full resize-none rounded-md border border-[#DCD8D0] bg-[#F5F3EE] px-3 py-2 text-sm text-[#141413] transition-colors duration-150 placeholder:text-[#7C7870] focus-visible:border-[#141413] focus-visible:bg-[#FDFCFA] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export { Textarea };
