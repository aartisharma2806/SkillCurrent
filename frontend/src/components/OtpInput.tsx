import { useRef } from 'react'

type OtpInputProps = {
  value: string
  onChange: (value: string) => void
  onComplete?: (value: string) => void
  disabled?: boolean
  length?: number
}

/**
 * Accessible 6-digit OTP input matching SkillCurrent's dark-navy auth theme:
 * - Auto-advance on digit entry
 * - Full clipboard paste distribution
 * - Backspace and arrow-key navigation
 */
export function OtpInput({
  value,
  onChange,
  onComplete,
  disabled = false,
  length = 6,
}: OtpInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([])
  const digits = Array.from({ length }, (_, idx) => value[idx] ?? '')

  const focusBox = (index: number) => {
    const target = refs.current[Math.max(0, Math.min(length - 1, index))]
    target?.focus()
    target?.select()
  }

  const emit = (nextDigits: string[]) => {
    const joined = nextDigits.join('').slice(0, length)
    onChange(joined)
    if (joined.length === length && !joined.includes('') && onComplete) {
      onComplete(joined)
    }
  }

  const handleChange = (index: number, raw: string) => {
    const numeric = raw.replace(/\D/g, '')
    if (!numeric) {
      const next = [...digits]
      next[index] = ''
      emit(next)
      return
    }
    const next = [...digits]
    if (numeric.length > 1) {
      // Handle autofill or multi-character input inside a single box.
      for (let i = 0; i < numeric.length && index + i < length; i += 1) {
        next[index + i] = numeric[i]
      }
      emit(next)
      focusBox(Math.min(length - 1, index + numeric.length))
      return
    }
    next[index] = numeric
    emit(next)
    if (index < length - 1) focusBox(index + 1)
  }

  const handleKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace') {
      if (digits[index]) {
        const next = [...digits]
        next[index] = ''
        emit(next)
      } else if (index > 0) {
        event.preventDefault()
        const next = [...digits]
        next[index - 1] = ''
        emit(next)
        focusBox(index - 1)
      }
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()
      focusBox(index - 1)
    } else if (event.key === 'ArrowRight' && index < length - 1) {
      event.preventDefault()
      focusBox(index + 1)
    }
  }

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, length)
    if (!pasted) return
    event.preventDefault()
    const next = Array.from({ length }, (_, idx) => pasted[idx] ?? '')
    emit(next)
    focusBox(Math.min(length - 1, pasted.length === length ? length - 1 : pasted.length))
  }

  return (
    <div className="grid grid-cols-6 gap-2 sm:gap-2.5" role="group" aria-label={`${length}-digit verification code`}>
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            refs.current[index] = el
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={length}
          disabled={disabled}
          value={digit}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={handlePaste}
          onFocus={(event) => event.target.select()}
          aria-label={`Digit ${index + 1} of ${length}`}
          className="h-12 w-full rounded-xl border border-white/[0.12] bg-[#0B1426] text-center text-[19px] font-semibold text-white outline-none transition tabular-nums placeholder:text-[#475569] hover:border-[#16C7D5]/55 focus:border-[#16C7D5] focus:ring-2 focus:ring-[#16C7D5]/25 disabled:opacity-50 sm:h-[52px] sm:text-[21px]"
          placeholder="·"
        />
      ))}
    </div>
  )
}
