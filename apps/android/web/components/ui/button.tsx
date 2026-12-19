import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";
const variants = cva(
  "btn inline-flex items-center justify-center gap-2 transition-all disabled:opacity-50",
  {
    variants: {
      variant: { default: "primary", outline: "outlineBtn", danger: "danger" },
    },
    defaultVariants: { variant: "default" },
  },
);
export function Button({
  asChild,
  variant,
  className,
  ...props
}: ComponentProps<"button"> & {
  asChild?: boolean;
  variant?: "default" | "outline" | "danger";
}) {
  const C = asChild ? Slot : "button";
  return (
    <C
      type={asChild ? undefined : "button"}
      className={variants({ variant, className })}
      {...props}
    />
  );
}
