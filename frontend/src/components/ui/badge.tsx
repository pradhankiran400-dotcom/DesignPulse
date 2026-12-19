import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-sm border px-2 py-0.5 text-[11px] font-medium tracking-tight transition-colors duration-150",
  {
    variants: {
      variant: {
        default: "border-[#BFDBFE] bg-[#EFF6FF] text-[#2563EB]",
        secondary: "border-[#DCD8D0] bg-[#F5F3EE] text-[#141413]",
        outline: "border-[#DCD8D0] bg-[#FDFCFA] text-[#4A4843]",
        pulse: "border-[#FECDD3] bg-[#FFF1F2] text-[#FF5A5F]",
        success: "border-[#99F6E4] bg-[#F0FDFA] text-[#0D9488]",
        warning: "border-[#FDE68A] bg-[#FFFBEB] text-[#D97706]",
        carbon: "border-[#141413] bg-[#141413] text-[#FDFCFA]",
      },
    },
    defaultVariants: {
      variant: "secondary",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
