/*
 * Purpose: Reusable styled button primitive supporting primary, soft, ghost, and danger variants plus sizes.
 * Main exports/functions: ButtonProps interface, Button component.
 * Connections: Imported across Options.tsx, Popup.tsx, SidePanel.tsx, OnboardingWizard.tsx, AiImportCard.tsx, and Options views.
 * Assumptions/risks: Pure presentational wrapper over HTMLButtonElement.
 */
import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'soft' | 'danger';
  size?: 'md' | 'sm';
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}) => {
  const variantClass = variant === 'soft' ? 'soft' : variant === 'danger' ? 'danger' : '';
  const sizeClass = size === 'sm' ? 'sm' : '';
  const classes = ['btn', variantClass, sizeClass, className].filter(Boolean).join(' ');

  return (
    <button className={classes} {...props}>
      {children}
    </button>
  );
};
