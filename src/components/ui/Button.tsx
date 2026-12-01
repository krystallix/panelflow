"use client";

import React from "react";
import {
  Button as PineButton,
  type ButtonProps as PineButtonProps,
} from "@risewise/pine-ui";
import { cn } from "@/lib/utils";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "destructive"
  | "danger"
  | "amber"
  | "emerald";

export type ButtonSize = "xs" | "sm" | "md" | "lg" | "icon" | "icon-sm";

export interface ButtonProps
  extends Omit<PineButtonProps, "variant" | "size" | "className"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

const EXTRA_VARIANT_CLASSES: Partial<Record<ButtonVariant, string>> = {
  amber:
    "bg-amber-500 text-slate-950 hover:bg-amber-400 shadow-flat",
  emerald:
    "bg-emerald-500 text-slate-950 hover:bg-emerald-400 shadow-flat",
};

const EXTRA_SIZE_CLASSES: Partial<Record<ButtonSize, string>> = {
  xs: "h-7 px-2.5 text-[11px] rounded-lg gap-1.5",
  "icon-sm": "h-7 w-7 rounded-lg p-0",
};

/**
 * Button primitive powered by @risewise/pine-ui with PanelFlow convenience variants & sizes.
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "outline", size = "sm", type = "button", ...props }, ref) => {
    const pineVariant: PineButtonProps["variant"] =
      variant === "danger"
        ? "destructive"
        : variant === "amber" || variant === "emerald"
        ? "primary"
        : variant;

    const pineSize: PineButtonProps["size"] =
      size === "xs" ? "sm" : size === "icon-sm" ? "icon" : size;

    return (
      <PineButton
        ref={ref}
        type={type}
        variant={pineVariant}
        size={pineSize}
        className={cn(
          EXTRA_VARIANT_CLASSES[variant],
          EXTRA_SIZE_CLASSES[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
