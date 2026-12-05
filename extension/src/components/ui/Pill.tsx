/*
 * Purpose: Semantic status badge pill supporting variants m (matched), r (review), a (ai), u (unmatched), and i (info).
 * Main exports/functions: PillVariant type, PillProps interface, Pill component.
 * Connections: Imported by SidePanel.tsx, Popup.tsx, OnboardingWizard.tsx, and Options views.
 * Assumptions/risks: Pure presentational span element.
 */
import React from 'react';

export type PillVariant = 'm' | 'r' | 'a' | 'u' | 'i';

export interface PillProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: PillVariant;
  children: React.ReactNode;
}

export const Pill: React.FC<PillProps> = ({ variant = 'i', children, className = '', ...props }) => {
  return (
    <span className={`pill ${variant} ${className}`} {...props}>
      {children}
    </span>
  );
};
