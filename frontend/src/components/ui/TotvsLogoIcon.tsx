// frontend/src/components/ui/TotvsLogoIcon.tsx
import React from 'react';
import { cn } from '../../lib/utils';

interface TotvsLogoIconProps {
  className?: string;
}

/**
 * Ícone estilizado da marca TOTVS com suporte a tema claro e escuro via currentColor.
 */
export const TotvsLogoIcon: React.FC<TotvsLogoIconProps> = ({ className }) => {
  return (
    <svg
      viewBox="0 0 100 82"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('w-7 h-7', className)}
      aria-hidden="true"
    >
      {/* Aba superior esquerda */}
      <path
        d="M4 10H29C35.5 18.5 41 28 45.5 38.5C37.5 30 28.5 25.5 19.5 23.5C12.5 22 7.5 16.5 4 10Z"
        fill="currentColor"
      />
      {/* Triângulo central superior */}
      <path
        d="M35 10H63C58 20 53 28.5 48.5 36.5C44.5 27.5 40 18.5 35 10Z"
        fill="currentColor"
      />
      {/* Corpo principal em V */}
      <path
        d="M17.5 28.5C24.5 29.5 30.5 33 36.5 39.5C41 44.5 44.8 49.5 48.2 54C55.5 42 63.5 25.5 72.5 10H96C80.5 32 67 53 54.5 71.5C51.5 75.8 46.5 75.8 43.5 71.5C34.5 57.5 26 43 17.5 28.5Z"
        fill="currentColor"
      />
    </svg>
  );
};
