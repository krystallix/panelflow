"use client";

import React from "react";
import { X } from "lucide-react";
import { Dialog, DialogContent, Button as PineButton } from "@risewise/pine-ui";
import { cn } from "@/lib/utils";

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClassName?: string;
  className?: string;
}

/**
 * Centered dialog modal powered by @risewise/pine-ui Dialog (accessible portal, Escape, backdrop).
 */
export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  children,
  maxWidthClassName = "max-w-md",
  className,
}) => {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className={cn(
          "gap-0 p-5 select-none",
          maxWidthClassName,
          className
        )}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
};

export interface ModalHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  onClose?: () => void;
  className?: string;
}

/**
 * Standard modal header with icon badge, title, optional subtitle, and close button.
 */
export const ModalHeader: React.FC<ModalHeaderProps> = ({
  title,
  subtitle,
  icon,
  onClose,
  className,
}) => (
  <div
    className={cn(
      "flex items-center justify-between pb-3 border-b border-border mb-4",
      className
    )}
  >
    <div className="flex items-center gap-2.5 min-w-0">
      {icon && (
        <div className="p-1.5 rounded-lg border border-border bg-muted text-muted-foreground shrink-0">
          {icon}
        </div>
      )}
      <div className="min-w-0">
        <h3 className="font-semibold text-sm tracking-tight text-foreground truncate">
          {title}
        </h3>
        {subtitle && (
          <p className="text-[11px] text-muted-foreground font-normal truncate max-w-[260px]">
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

export const ModalBody: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => <div className={cn("space-y-4", className)} {...props} />;

export const ModalFooter: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => (
  <div
    className={cn(
      "flex items-center justify-end gap-2 pt-4 mt-4 border-t border-border",
      className
    )}
    {...props}
  />
);
