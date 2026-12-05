/*
 * Purpose: Accessible toggle switch button (`role="switch"`, `aria-checked`) for boolean settings.
 * Main exports/functions: SwitchProps interface, Switch component.
 * Connections: Imported by SettingsView.tsx and PreferencesView.tsx.
 * Assumptions/risks: Controlled component; parent owns checked state.
 */
import React from 'react';

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  className?: string;
}

export const Switch: React.FC<SwitchProps> = ({ checked, onChange, label, className = '' }) => {
  return (
    <button
      type="button"
      className={`sw ${className}`.trim()}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
    />
  );
};
