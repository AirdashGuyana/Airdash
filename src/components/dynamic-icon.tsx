'use client';

import { icons, LucideProps, ShieldCheck } from 'lucide-react';
import React from 'react';

interface DynamicIconProps extends Omit<LucideProps, 'name'> {
  name?: string;
}

export const DynamicIcon = ({ name, ...props }: DynamicIconProps) => {
  if (!name) {
    return <ShieldCheck {...props} />;
  }

  const LucideIcon = icons[name as keyof typeof icons];

  if (!LucideIcon) {
    // Return a default icon if the name is invalid
    return <ShieldCheck {...props} />;
  }

  return <LucideIcon {...props} />;
};
