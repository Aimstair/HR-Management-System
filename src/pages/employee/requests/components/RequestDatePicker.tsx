import React from 'react';
import { CalendarIcon } from 'lucide-react';
import type { Matcher } from 'react-day-picker';
import { Button } from '../../../../../components/ui/button';
import { Calendar } from '../../../../../components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '../../../../../components/ui/popover';
import { cn } from '../../../../lib/utils';

interface RequestDatePickerProps {
  id: string;
  value: string; // YYYY-MM-DD
  onChange: (value: string) => void;
  allowWeekends?: boolean;
  minDate?: string; // YYYY-MM-DD
  /** Dates that cannot be picked because the employee is already on leave (YYYY-MM-DD). */
  onLeaveDates?: string[];
  disabled?: boolean;
  placeholder?: string;
}

const fromDateKey = (value: string): Date | undefined => {
  const [year, month, day] = value.split('-').map(Number);
  return year && month && day ? new Date(year, month - 1, day) : undefined;
};

const toDateKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const formatLabel = (date: Date): string =>
  new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(date);

const RequestDatePicker: React.FC<RequestDatePickerProps> = ({
  id,
  value,
  onChange,
  allowWeekends = false,
  minDate,
  onLeaveDates = [],
  disabled = false,
  placeholder = 'Select a date',
}) => {
  const [open, setOpen] = React.useState(false);
  const selected = value ? fromDateKey(value) : undefined;
  const minimum = minDate ? fromDateKey(minDate) : undefined;

  const onLeaveDays = React.useMemo(
    () => onLeaveDates.map(fromDateKey).filter((date): date is Date => Boolean(date)),
    [onLeaveDates],
  );

  const disabledDays = React.useMemo<Matcher[]>(() => {
    const matchers: Matcher[] = [...onLeaveDays];
    if (!allowWeekends) {
      matchers.push({ dayOfWeek: [0, 6] });
    }
    if (minimum) {
      matchers.push({ before: minimum });
    }
    return matchers;
  }, [allowWeekends, minimum?.getTime(), onLeaveDays]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          className={cn('w-full justify-start font-normal', !selected && 'text-muted-foreground')}
        >
          <CalendarIcon className="mr-2 h-4 w-4" />
          {selected ? formatLabel(selected) : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected ?? minimum}
          disabled={disabledDays}
          modifiers={{ onLeave: onLeaveDays }}
          modifiersClassNames={{ onLeave: 'rounded-md bg-violet-100 [&_button]:text-violet-900 [&_button]:line-through' }}
          onSelect={(date) => {
            if (date) {
              onChange(toDateKey(date));
              setOpen(false);
            }
          }}
        />
        {!allowWeekends ? (
          <p className="border-t px-3 py-2 text-xs text-muted-foreground">Weekends are not available for this request.</p>
        ) : null}
        {onLeaveDays.length > 0 ? (
          <p className="flex items-center gap-1.5 border-t px-3 py-2 text-xs text-muted-foreground">
            <span className="inline-block h-3 w-3 rounded-sm bg-violet-200" />
            Already on leave (filed or approved)
          </p>
        ) : null}
      </PopoverContent>
    </Popover>
  );
};

export default RequestDatePicker;
