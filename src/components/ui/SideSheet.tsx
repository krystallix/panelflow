"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  Button as PineButton,
} from "@risewise/pine-ui";
import { cn } from "@/lib/utils";

export interface SideSheetProps {
  isOpen: boolean;
  onClose: () => void;
  side?: "left" | "right";
  /**
   * When false, renders without a blocking backdrop so canvas interactions remain active.
   */
  modal?: boolean;
  widthClassName?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Slide-over side panel powered by @risewise/pine-ui Sheet (modal) and Pine UI surface tokens (non-blocking inspector).
 */
export const SideSheet: React.FC<SideSheetProps> = ({
  isOpen,
  onClose,
  side = "right",
  modal = false,
  widthClassName = "w-80 sm:w-96",
  className,
  children,
}) => {
  useEffect(() => {
    if (!isOpen || modal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, modal, onClose]);

  if (modal) {
    return (
      <Sheet
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <SheetContent
          side={side}
          showCloseButton={false}
          className={cn("p-0", widthClassName, className)}
        >
          {children}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <aside
      aria-hidden={!isOpen}
      onClick={(e) => e.stopPropagation()}
      className={cn(
        "fixed top-14 bottom-0 md:bottom-9 z-40 shadow-overlay flex flex-col transition-transform duration-300 ease-in-out border-border bg-surface text-surface-foreground",
        side === "right" ? "right-0 border-l" : "left-0 border-r",
        side === "right"
          ? isOpen
            ? "translate-x-0"
            : "translate-x-full pointer-events-none"
          : isOpen
          ? "translate-x-0"
          : "-translate-x-full pointer-events-none",
        widthClassName,
        className
      )}
    >
      {children}
    </aside>
  );
};

export interface SideSheetHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  onClose?: () => void;
  className?: string;
}

export const SideSheetHeader: React.FC<SideSheetHeaderProps> = ({
  title,
  subtitle,
  icon,
  onClose,
  className,
}) => (
  <div
    className={cn(
      "px-5 py-3.5 border-b border-border flex items-center justify-between shrink-0",
      className
    )}
  >
    <div className="flex items-center gap-2.5 min-w-0">
      {icon && (
        <span className="text-muted-foreground shrink-0 flex items-center justify-center">
          {icon}
        </span>
      )}
      <div className="min-w-0">
        <h2 className="font-semibold text-foreground text-sm tracking-tight truncate">
          {title}
        </h2>
        {subtitle && (
          <p className="text-[11px] text-muted-foreground truncate">
            {subtitle}
          </p>
        )}
      </div>
    </div>
    {onClose && (
      <PineButton
        type="button"
        variant="ghost"
        size="icon"
        onClick={onClose}
        className="h-7 w-7 shrink-0"
        title="Close"
        aria-label="Close"
      >
        <X className="w-4 h-4" />
      </PineButton>
    )}
  </div>
);

export const SideSheetBody: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => (
  <div
    className={cn("flex-1 overflow-y-auto px-5 py-4 space-y-5 text-xs", className)}
    {...props}
  />
);

export const SideSheetFooter: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => (
  <div
    className={cn(
      "px-5 py-3.5 border-t border-border bg-surface flex items-center justify-between shrink-0",
      className
    )}
    {...props}
  />
);
