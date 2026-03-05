'use client';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from './ui/button';
import { Calculator as LucideCalculator } from 'lucide-react';
import { Calculator } from './calculator';
import { useState } from 'react';

interface CalculatorDialogProps {
    initialValue?: number;
    onConfirm: (value: number) => void;
}

export function CalculatorDialog({ initialValue, onConfirm }: CalculatorDialogProps) {
    const [isOpen, setIsOpen] = useState(false);

    const handleConfirm = (value: number) => {
        onConfirm(value);
        setIsOpen(false);
    }
    
    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                <Button type="button" variant="outline" size="icon" className="h-10 w-10 shrink-0">
                    <LucideCalculator className="h-4 w-4" />
                    <span className="sr-only">Open calculator</span>
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[320px]">
                <DialogHeader>
                <DialogTitle>Calculator</DialogTitle>
                </DialogHeader>
                <Calculator 
                    initialValue={initialValue}
                    onConfirm={handleConfirm}
                    onClose={() => setIsOpen(false)}
                />
            </DialogContent>
        </Dialog>
    )
}
