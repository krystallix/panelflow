"use client";

import React from "react";
import {
  Badge as PineBadge,
  type BadgeProps as PineBadgeProps,
} from "@risewise/pine-ui";

export type BadgeVariant =
  | "neutral"
  | "accent"
  | "success"
  | "destructive"
  | "info"
  | "amber"
  | "emerald"
  | "red"
  | "blue";

export interface BadgeProps extends Omit<PineBadgeProps, "variant"> {
  variant?: BadgeVariant;
}

const VARIANT_MAP: Record<BadgeVariant, NonNullable<PineBadgeProps["variant"]>> = {
  neutral: "neutral",
  accent: "accent",
  success: "success",
  destructive: "destructive",
  info: "info",
  amber: "accent",
  emerald: "success",
  red: "destructive",
  blue: "info",
};

/**
 * Compact status pill/badge powered by @risewise/pine-ui.
 */
export const Badge: React.FC<BadgeProps> = ({
  variant = "neutral",
  ...props
}) => {
  return <PineBadge variant={VARIANT_MAP[variant]} {...props} />;
};
