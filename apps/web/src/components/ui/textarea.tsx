import * as React from 'react'
import { cn } from '@/lib/utils'

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'placeholder:text-muted-foreground border-input flex field-sizing-content min-h-16 w-full rounded-none border-2 border-ink bg-cream px-3 py-2 text-base shadow-[3px_3px_0_0_var(--arcade-ink)] transition-[color,box-shadow] outline-none disabled:opacity-50 md:text-sm focus-visible:shadow-[3px_3px_0_0_var(--arcade-red)]',
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
