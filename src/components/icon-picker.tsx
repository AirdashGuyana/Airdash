'use client';

import * as React from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { iconNames } from '@/lib/lucide-icons';
import { DynamicIcon } from './dynamic-icon';
import { cn } from '@/lib/utils';
import { Check, Search } from 'lucide-react';

interface IconPickerProps {
  value?: string;
  onChange: (value: string) => void;
  defaultValue?: string;
}

export function IconPicker({ value, onChange, defaultValue }: IconPickerProps) {
  const [search, setSearch] = React.useState('');
  const [isOpen, setIsOpen] = React.useState(false);

  const filteredIcons = React.useMemo(() => {
    if (!search) return iconNames;
    return iconNames.filter(name => name.toLowerCase().includes(search.toLowerCase()));
  }, [search]);

  const selectedIcon = value || defaultValue;

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" className={cn("w-full justify-start gap-2", !selectedIcon && "text-muted-foreground")}>
          {selectedIcon ? <DynamicIcon name={selectedIcon} /> : <Search />}
          {selectedIcon ? selectedIcon : 'Select an icon'}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0">
        <div className="p-2 border-b">
            <Input
                placeholder="Search icons..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full"
            />
        </div>
        <ScrollArea className="h-64">
            <div className="p-2 grid grid-cols-6 gap-1">
                {filteredIcons.map(iconName => (
                    <Button
                        key={iconName}
                        variant="ghost"
                        size="icon"
                        className={cn("h-10 w-10 relative", selectedIcon === iconName && "bg-primary/10 text-primary")}
                        onClick={() => {
                            onChange(iconName);
                            setIsOpen(false);
                        }}
                    >
                        <DynamicIcon name={iconName} className="h-5 w-5" />
                        {selectedIcon === iconName && <Check className="h-3 w-3 absolute bottom-1 right-1 text-primary" />}
                    </Button>
                ))}
            </div>
            {filteredIcons.length === 0 && (
                <p className="text-center text-sm text-muted-foreground py-4">No icons found.</p>
            )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
