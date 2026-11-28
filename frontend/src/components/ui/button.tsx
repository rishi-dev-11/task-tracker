import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 disabled:pointer-events-none disabled:opacity-50 cursor-pointer active:scale-[0.98]",
  {
    variants: {
      variant: {
        default:
          "bg-[#6366F1] text-white hover:bg-[#5558E6] border border-indigo-400/20 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12)]",
        secondary:
          "bg-[#181B24] text-slate-200 hover:bg-[#202430] border border-white/10",
        destructive:
          "bg-rose-600/90 text-white hover:bg-rose-500 border border-rose-400/20",
        outline:
          "border border-white/10 bg-transparent text-slate-200 hover:bg-white/[0.05]",
        ghost: "text-slate-400 hover:bg-white/[0.06] hover:text-slate-100",
        success:
          "bg-emerald-600/90 text-white hover:bg-emerald-500 border border-emerald-400/20",
      },
      size: {
        default: "h-9 px-3.5 py-2",
        sm: "h-8 rounded-lg px-2.5 text-xs",
        lg: "h-10 rounded-lg px-5 text-sm",
        icon: "h-8 w-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
