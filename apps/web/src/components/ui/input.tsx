import * as React from 'react'
import { cn } from '@/lib/utils'

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'placeholder:text-muted-foreground border-input h-9 w-full min-w-0 rounded-none border-2 border-ink bg-cream px-3 py-1 text-base shadow-[3px_3px_0_0_var(--arcade-ink)] transition-[color,box-shadow] outline-none disabled:opacity-50 md:text-sm focus-visible:shadow-[3px_3px_0_0_var(--arcade-red)]',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
