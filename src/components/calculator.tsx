'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';

interface CalculatorProps {
  initialValue?: number;
  onConfirm: (value: number) => void;
  onClose: () => void;
}

export function Calculator({ initialValue = 0, onConfirm, onClose }: CalculatorProps) {
  const [input, setInput] = useState(String(initialValue));
  const [previousValue, setPreviousValue] = useState<string | null>(null);
  const [operator, setOperator] = useState<string | null>(null);
  const [isResult, setIsResult] = useState(false);

  const handleNumberClick = (num: string) => {
    if (isResult) {
      setInput(num);
      setIsResult(false);
    } else {
      setInput(prev => (prev === '0' ? num : (prev.length < 12 ? prev + num : prev)));
    }
  };

  const handleDecimalClick = () => {
    if (!input.includes('.')) {
      setInput(input + '.');
      setIsResult(false);
    }
  };

  const handleOperatorClick = (op: string) => {
    if (previousValue !== null && operator && !isResult) {
      handleEquals();
      setPreviousValue(input);
    } else {
      setPreviousValue(input);
    }
    setOperator(op);
    setInput('0');
    setIsResult(true); // Prepare for next number input
    // A bit of a hack to allow chaining operations
    setTimeout(() => setIsResult(false), 0);
  };
  
  const handleBackspace = () => {
    if (isResult) return;
    setInput(prev => prev.length > 1 ? prev.slice(0, -1) : '0');
  }

  const handleEquals = useCallback(() => {
    if (previousValue === null || !operator) return;

    const currentValue = parseFloat(input);
    const prev = parseFloat(previousValue);
    let result: number;

    switch (operator) {
      case '+': result = prev + currentValue; break;
      case '-': result = prev - currentValue; break;
      case '*': result = prev * currentValue; break;
      case '/': result = prev / currentValue; break;
      default: return;
    }
    setInput(String(Number(result.toPrecision(10))));
    setPreviousValue(null);
    setOperator(null);
    setIsResult(true);
  }, [input, operator, previousValue]);

  const handleClear = () => {
    setInput('0');
    setPreviousValue(null);
    setOperator(null);
    setIsResult(false);
  };

  const handleConfirmClick = useCallback(() => {
    onConfirm(parseFloat(input));
    onClose();
  }, [input, onConfirm, onClose]);

   useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const { key } = event;

      if (key >= '0' && key <= '9') {
        handleNumberClick(key);
      } else if (key === '.') {
        handleDecimalClick();
      } else if (['+', '-', '*', '/'].includes(key)) {
        handleOperatorClick(key);
      } else if (key === 'Enter' || key === '=') {
        if (operator) {
            handleEquals();
        } else {
            handleConfirmClick();
        }
      } else if (key === 'Backspace') {
        handleBackspace();
      } else if (key === 'Escape') {
        onClose();
      } else if (key.toLowerCase() === 'c') {
        handleClear();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
   }, [handleEquals, handleConfirmClick, onClose, operator]);


  return (
    <div className="bg-background rounded-lg p-4 space-y-4 w-full max-w-xs mx-auto">
        <div className="bg-muted rounded-md p-2 text-right">
            <div className="text-sm text-muted-foreground break-words h-5">
                {previousValue !== null ? `${previousValue} ${operator}` : '\u00A0'}
            </div>
            <div className="text-3xl font-bold break-all h-10">{input}</div>
        </div>
      <div className="grid grid-cols-4 gap-2">
        <Button variant="outline" className="col-span-2 text-lg" onClick={handleClear}>C</Button>
        <Button variant="outline" className="text-lg" onClick={handleBackspace}>⌫</Button>
        <Button variant="outline" className="text-lg" onClick={() => handleOperatorClick('/')}>÷</Button>

        <Button variant="secondary" className="text-lg" onClick={() => handleNumberClick('7')}>7</Button>
        <Button variant="secondary" className="text-lg" onClick={() => handleNumberClick('8')}>8</Button>
        <Button variant="secondary" className="text-lg" onClick={() => handleNumberClick('9')}>9</Button>
        <Button variant="outline" className="text-lg" onClick={() => handleOperatorClick('*')}>×</Button>

        <Button variant="secondary" className="text-lg" onClick={() => handleNumberClick('4')}>4</Button>
        <Button variant="secondary" className="text-lg" onClick={() => handleNumberClick('5')}>5</Button>
        <Button variant="secondary" className="text-lg" onClick={() => handleNumberClick('6')}>6</Button>
        <Button variant="outline" className="text-lg" onClick={() => handleOperatorClick('-')}>-</Button>

        <Button variant="secondary" className="text-lg" onClick={() => handleNumberClick('1')}>1</Button>
        <Button variant="secondary" className="text-lg" onClick={() => handleNumberClick('2')}>2</Button>
        <Button variant="secondary" className="text-lg" onClick={() => handleNumberClick('3')}>3</Button>
        <Button variant="outline" className="text-lg" onClick={() => handleOperatorClick('+')}>+</Button>
        
        <Button variant="secondary" className="col-span-2 text-lg" onClick={() => handleNumberClick('0')}>0</Button>
        <Button variant="secondary" className="text-lg" onClick={handleDecimalClick}>.</Button>
        <Button variant="primary" className="text-lg" onClick={handleEquals}>=</Button>
      </div>
       <Button className="w-full text-base" onClick={handleConfirmClick}>Use Value</Button>
    </div>
  );
}
