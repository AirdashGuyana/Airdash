'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Lock } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface PinLockScreenProps {
  correctPin: string;
  onUnlock: () => void;
}

export function PinLockScreen({ correctPin, onUnlock }: PinLockScreenProps) {
  const [pin, setPin] = useState('');
  const { toast } = useToast();

  const handleUnlock = () => {
    if (pin === correctPin) {
      onUnlock();
    } else {
      toast({
        variant: 'destructive',
        title: 'Incorrect PIN',
        description: 'Please try again.',
      });
      setPin('');
    }
  };

  return (
    <div className="flex items-center justify-center h-full min-h-[50vh]">
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <div className="mx-auto bg-muted rounded-full p-3 w-fit">
            <Lock className="h-8 w-8 text-muted-foreground" />
          </div>
          <CardTitle className="mt-4">Master Management Locked</CardTitle>
          <CardDescription>Enter the PIN to access this section.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            type="password"
            placeholder="Enter PIN"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleUnlock()}
            className="text-center text-lg tracking-widest"
          />
          <Button onClick={handleUnlock} className="w-full">
            Unlock
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
