'use client';

import { Zap, Scale, BookOpenText, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { ResponseMode } from '@/types/models';

interface ResponseModeSelectorProps {
  value: ResponseMode;
  onChange: (mode: ResponseMode) => void;
  disabled?: boolean;
  variant?: 'dropdown' | 'buttons';
}

const RESPONSE_MODES = [
  {
    value: 'quick' as const,
    label: 'Quick',
    description: '2-4 sentences with one key verse',
    icon: Zap,
    color: 'text-blue-500',
  },
  {
    value: 'balanced' as const,
    label: 'Balanced',
    description: 'Summary, insights, and application',
    icon: Scale,
    color: 'text-purple-500',
  },
  {
    value: 'deep' as const,
    label: 'Deep Study',
    description: 'In-depth theological analysis',
    icon: BookOpenText,
    color: 'text-orange-500',
  },
  {
    value: 'general' as const,
    label: 'General',
    description: 'Natural conversation',
    icon: MessageSquare,
    color: 'text-gray-500',
  },
];

export function ResponseModeSelector({
  value,
  onChange,
  disabled,
  variant = 'dropdown',
}: ResponseModeSelectorProps) {
  const currentMode = RESPONSE_MODES.find((m) => m.value === value) || RESPONSE_MODES[1];
  const Icon = currentMode.icon;

  if (variant === 'buttons') {
    return (
      <div className="flex flex-wrap gap-2">
        {RESPONSE_MODES.map((mode) => {
          const ModeIcon = mode.icon;
          return (
            <Button
              key={mode.value}
              variant={value === mode.value ? 'default' : 'outline'}
              size="sm"
              onClick={() => onChange(mode.value)}
              disabled={disabled}
              className="gap-2"
            >
              <ModeIcon className={cn('h-4 w-4', value !== mode.value && mode.color)} />
              {mode.label}
            </Button>
          );
        })}
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={disabled} className="gap-2">
          <Icon className={cn('h-4 w-4', currentMode.color)} />
          {currentMode.label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {RESPONSE_MODES.map((mode) => {
          const ModeIcon = mode.icon;
          return (
            <DropdownMenuItem
              key={mode.value}
              onClick={() => onChange(mode.value)}
              className={cn(
                'flex flex-col items-start gap-1 py-3',
                value === mode.value && 'bg-accent'
              )}
            >
              <div className="flex items-center gap-2">
                <ModeIcon className={cn('h-4 w-4', mode.color)} />
                <span className="font-medium">{mode.label}</span>
              </div>
              <span className="text-xs text-muted-foreground pl-6">
                {mode.description}
              </span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
