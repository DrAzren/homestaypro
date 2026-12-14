import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { Slot } from "radix-ui";
import * as React from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[12px] text-sm font-medium transition-[background-color,box-shadow,transform,color,border-color] duration-200 ease-[var(--ease-smooth)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-royal text-white shadow-[0_1px_2px_rgb(65_105_225/0.4)] hover:bg-royal-600 hover:shadow-[0_6px_16px_-6px_rgb(65_105_225/0.6)]",
        navy: "bg-navy text-white hover:bg-navy-700",
        secondary: "border border-line bg-surface text-ink hover:border-[#d0d8e8] hover:bg-canvas",
        soft: "bg-royal-50 text-royal-700 hover:bg-sky",
        ghost: "text-ink-2 hover:bg-navy/5 hover:text-ink",
        danger: "bg-danger text-white hover:bg-danger-ink",
        "danger-soft": "bg-danger-soft text-danger-ink hover:bg-[#f9dcdc]",
        link: "h-auto rounded-none p-0 text-royal hover:underline active:scale-100",
      },
      size: {
        sm: "h-8 px-3 text-[13px]",
        md: "h-10 px-4",
        lg: "h-11 px-5 text-[15px]",
        icon: "size-10",
        "icon-sm": "size-8 rounded-[10px]",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild, loading, disabled, children, type, ...props }, ref) => {
    const Comp = asChild ? Slot.Root : "button";
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : (type ?? "button")}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {asChild ? (
          children
        ) : (
          <>
            {loading && <Loader2 className="animate-spin" aria-hidden />}
            {children}
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export { buttonVariants };
