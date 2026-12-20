import * as React from "react"
import { format } from "date-fns"
import { Calendar as CalendarIcon, X } from "lucide-react"

import { cn } from "../lib/utils"
import { Calendar } from "./calendar"
import { Popover, PopoverContent, PopoverTrigger } from "./popover"

function toIsoDateString(val: unknown): string {
    if (val == null) return ""
    const str = String(val).trim()
    if (!str) return ""
    const match = str.match(/^(\d{4}-\d{2}-\d{2})/)
    return match ? match[1] : ""
}

function parseIsoDate(iso: string): Date | undefined {
    const clean = toIsoDateString(iso)
    if (!clean) return undefined
    const [y, m, d] = clean.split("-").map(Number)
    if (!y || !m || !d) return undefined
    const date = new Date(y, m - 1, d)
    if (
        date.getFullYear() !== y ||
        date.getMonth() !== m - 1 ||
        date.getDate() !== d
    ) {
        return undefined
    }
    return date
}

export interface DatePickerProps
    extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
    type?: string
}

const DatePicker = React.forwardRef<HTMLInputElement, DatePickerProps>(
    (
        {
            className,
            value,
            defaultValue,
            onChange,
            onBlur,
            placeholder = "Select date...",
            disabled,
            readOnly,
            required,
            min,
            max,
            id,
            name,
            title,
            "aria-label": ariaLabel,
            "aria-labelledby": ariaLabelledBy,
            type: _type,
            ...rest
        },
        forwardedRef
    ) => {
        const isControlled = value !== undefined
        const [uncontrolledValue, setUncontrolledValue] = React.useState<string>(() =>
            toIsoDateString(defaultValue)
        )
        const [open, setOpen] = React.useState(false)
        const hiddenInputRef = React.useRef<HTMLInputElement | null>(null)

        const setRefs = React.useCallback(
            (node: HTMLInputElement | null) => {
                hiddenInputRef.current = node
                if (typeof forwardedRef === "function") {
                    forwardedRef(node)
                } else if (forwardedRef) {
                    forwardedRef.current = node
                }
            },
            [forwardedRef]
        )

        // Sync initial value set imperatively via ref (e.g. react-hook-form register/defaultValues)
        React.useEffect(() => {
            if (!isControlled && hiddenInputRef.current) {
                const domVal = toIsoDateString(hiddenInputRef.current.value)
                if (domVal && domVal !== uncontrolledValue) {
                    setUncontrolledValue(domVal)
                }
            }
        }, [isControlled, uncontrolledValue])

        const currentValue = isControlled
            ? toIsoDateString(value)
            : uncontrolledValue
        const selectedDate = React.useMemo(
            () => parseIsoDate(currentValue),
            [currentValue]
        )
        const minDate = React.useMemo(
            () => (typeof min === "string" ? parseIsoDate(min) : undefined),
            [min]
        )
        const maxDate = React.useMemo(
            () => (typeof max === "string" ? parseIsoDate(max) : undefined),
            [max]
        )

        const disabledDays = React.useMemo(() => {
            if (!minDate && !maxDate) return undefined
            return (date: Date) => {
                if (minDate && date < minDate) return true
                if (maxDate && date > maxDate) return true
                return false
            }
        }, [minDate, maxDate])

        const emitChange = React.useCallback(
            (nextIso: string) => {
                if (!isControlled) {
                    setUncontrolledValue(nextIso)
                }
                const el = hiddenInputRef.current
                if (el) {
                    el.value = nextIso
                }
                const target = el ?? ({
                    value: nextIso,
                    name: name ?? "",
                    id: id ?? "",
                } as HTMLInputElement)

                const syntheticEvent = {
                    target,
                    currentTarget: target,
                    type: "change",
                    bubbles: true,
                    cancelable: false,
                    defaultPrevented: false,
                    isDefaultPrevented: () => false,
                    isPropagationStopped: () => false,
                    persist: () => {},
                    preventDefault: () => {},
                    stopPropagation: () => {},
                } as unknown as React.ChangeEvent<HTMLInputElement>

                onChange?.(syntheticEvent)

                if (onBlur) {
                    const blurEvent = {
                        ...syntheticEvent,
                        type: "blur",
                    } as unknown as React.FocusEvent<HTMLInputElement>
                    onBlur(blurEvent)
                }
            },
            [isControlled, name, id, onChange, onBlur]
        )

        const handleSelect = (date: Date | undefined) => {
            if (disabled || readOnly) return
            const nextIso = date ? format(date, "yyyy-MM-dd") : ""
            emitChange(nextIso)
            setOpen(false)
        }

        const handleClear = (e: React.MouseEvent | React.KeyboardEvent) => {
            e.preventDefault()
            e.stopPropagation()
            if (disabled || readOnly) return
            emitChange("")
        }

        const hasCustomWidth = Boolean(className && /\bw-(?!full\b)/.test(className))

        return (
            <div className={cn("relative inline-flex items-center", !hasCustomWidth && "w-full")}>
                <input
                    ref={setRefs}
                    type="text"
                    tabIndex={-1}
                    aria-hidden="true"
                    name={name}
                    value={currentValue}
                    onChange={() => {}}
                    required={required}
                    disabled={disabled}
                    className="sr-only pointer-events-none"
                    {...rest}
                />
                <Popover open={open} onOpenChange={(nextOpen) => {
                    if (disabled || readOnly) return
                    setOpen(nextOpen)
                }}>
                    <PopoverTrigger asChild>
                        <button
                            id={id}
                            type="button"
                            disabled={disabled}
                            title={title}
                            aria-label={ariaLabel}
                            aria-labelledby={ariaLabelledBy}
                            className={cn(
                                "flex h-10 w-full items-center justify-between gap-2 rounded-lg border-2 border-slate-300 bg-white px-3 py-2 text-left text-sm text-black ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 focus-visible:border-blue-500 shadow-sm transition-all hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-50",
                                !selectedDate && "text-slate-400",
                                className
                            )}
                        >
                            <span className="flex items-center gap-1.5 truncate">
                                <CalendarIcon className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                                <span className="truncate">
                                    {selectedDate
                                        ? format(selectedDate, "dd MMM yyyy")
                                        : placeholder}
                                </span>
                            </span>
                            {selectedDate && !disabled && !readOnly && (
                                <span
                                    role="button"
                                    tabIndex={0}
                                    onClick={handleClear}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter" || e.key === " ") {
                                            handleClear(e)
                                        }
                                    }}
                                    className="rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
                                    aria-label="Clear date"
                                >
                                    <X className="h-3 w-3" />
                                </span>
                            )}
                        </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0 z-[100]" align="start">
                        <Calendar
                            mode="single"
                            selected={selectedDate}
                            defaultMonth={selectedDate}
                            onSelect={handleSelect}
                            disabled={disabledDays}
                            initialFocus
                        />
                    </PopoverContent>
                </Popover>
            </div>
        )
    }
)
DatePicker.displayName = "DatePicker"

export { DatePicker }
