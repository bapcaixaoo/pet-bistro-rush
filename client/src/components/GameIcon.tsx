import React from 'react';

export interface GameIconProps {
  name: string;
  size?: number;
  className?: string;
  alt?: string;
}

export const GameIcon: React.FC<GameIconProps> = ({ name, size = 20, className = '', alt = '' }) => {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return (
    <img
      src={`/assets/ui/${slug}.webp`}
      width={size}
      height={size}
      alt={alt}
      className={className}
      draggable={false}
      style={{ display: 'inline-block', objectFit: 'contain', flexShrink: 0 }}
    />
  );
};
