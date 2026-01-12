'use client';

import { useState } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';

interface CalculatorProps {
  initialValue?: number;
  onConfirm: (value: number) => void;
  onClose: () => void;
}

export function Calculator({ initialValue = 0, onConfirm, onClose }: CalculatorProps) {
  const [input, setInput] = useState(String(initialValue));
  const [previousValue, setPreviousValue] = useState<number | null>(null);
  const [operator, setOperator] = useState<string | null>(null);

  const handleNumberClick = (num: string) => {
    if (input === '0' && num !== '.') {
      setInput(num);
    } else {
      setInput(prev => (prev.length < 12 ? prev + num : prev));
    }
  };

  const handleDecimalClick = () => {
    if (!input.includes('.')) {
      setInput(input + '.');
    }
  };

  const handleOperatorClick = (op: string) => {
    if (previousValue !== null && operator) {
      handleEquals();
      setOperator(op);
    } else {
      setPreviousValue(parseFloat(input));
      setInput('0');
      setOperator(op);
    }
  };

  const handleEquals = () => {
    if (previousValue === null || !operator) return;

    const currentValue = parseFloat(input);
    let result: number;

    switch (operator) {
      case '+':
        result = previousValue + currentValue;
        break;
      case '-':
        result = previousValue - currentValue;
        break;
      case '*':
        result = previousValue * currentValue;
        break;
      case '/':
        result = previousValue / currentValue;
        break;
      default:
        return;
    }
    setInput(String(result));
    setPreviousValue(null);
    setOperator(null);
  };

  const handleClear = () => {
    setInput('0');
    setPreviousValue(null);
    setOperator(null);
  };

  const handleConfirmClick = () => {
    onConfirm(parseFloat(input));
    onClose();
  };

  return (
    <div className="bg-background rounded-lg p-4 space-y-4 w-full max-w-xs mx-auto">
        <div className="bg-muted rounded-md p-2 text-right">
            <div className="text-sm text-muted-foreground break-words">
                {previousValue !== null ? `${previousValue} ${operator}` : '\u00A0'}
            </div>
            <div className="text-3xl font-bold break-all">{input}</div>
        </div>
      <div className="grid grid-cols-4 gap-2">
        <Button variant="outline" className="col-span-2" onClick={handleClear}>C</Button>
        <Button variant="outline" onClick={() => handleOperatorClick('/')}>÷</Button>
        <Button variant="outline" onClick={() => handleOperatorClick('*')}>×</Button>

        <Button variant="secondary" onClick={() => handleNumberClick('7')}>7</Button>
        <Button variant="secondary" onClick={() => handleNumberClick('8')}>8</Button>
        <Button variant="secondary" onClick={() => handleNumberClick('9')}>9</Button>
        <Button variant="outline" onClick={() => handleOperatorClick('-')}>-</Button>

        <Button variant="secondary" onClick={() => handleNumberClick('4')}>4</Button>
        <Button variant="secondary" onClick={() => handleNumberClick('5')}>5</Button>
        <Button variant="secondary" onClick={() => handleNumberClick('6')}>6</Button>
        <Button variant="outline" onClick={() => handleOperatorClick('+')}>+</Button>

        <div className="col-span-3 grid grid-cols-3 gap-2">
            <Button variant="secondary" onClick={() => handleNumberClick('1')}>1</Button>
            <Button variant="secondary" onClick={() => handleNumberClick('2')}>2</Button>
            <Button variant="secondary" onClick={() => handleNumberClick('3')}>3</Button>
            <Button variant="secondary" className="col-span-2" onClick={() => handleNumberClick('0')}>0</Button>
            <Button variant="secondary" onClick={handleDecimalClick}>.</Button>
        </div>
        <Button variant="outline" className="row-span-2 h-full" onClick={handleEquals}>=</Button>
      </div>
       <Button className="w-full" onClick={handleConfirmClick}>Use Value</Button>
    </div>
  );
}