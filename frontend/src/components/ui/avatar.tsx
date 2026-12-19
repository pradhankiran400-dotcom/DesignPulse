import * as React from "react";
import { cn, getInitials } from "@/lib/utils";

interface AvatarProps {
  name: string;
  src?: string | null;
  className?: string;
}

export function Avatar({ name, src, className }: AvatarProps) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        className={cn(
          "h-8 w-8 shrink-0 rounded-md border border-[#DCD8D0] object-cover",
          className
        )}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#DCD8D0] bg-[#F5F3EE] text-[11px] font-semibold text-[#141413]",
        className
      )}
    >
      {getInitials(name)}
    </div>
  );
}
