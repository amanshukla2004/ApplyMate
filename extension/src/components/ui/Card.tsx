/*
 * Purpose: Glassmorphic surface container card component.
 * Main exports/functions: CardProps interface, Card component.
 * Connections: Imported by Options views and UI surfaces; styled via components.css.
 * Assumptions/risks: Pure presentational wrapper over HTMLDivElement.
 */
import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  glass?: boolean;
}

export const Card: React.FC<CardProps> = ({ glass = true, children, className = '', ...props }) => {
  return (
    <div className={`${glass ? 'glass' : ''} card ${className}`.trim()} {...props}>
      {children}
    </div>
  );
};
