import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SAMPLE_RESUME } from '@ra/shared'
import { ResumeInput } from '@/components/ResumeInput'
import { ResumeViewer } from '@/components/ResumeViewer'
import { AnswerText } from '@/components/AskPanel'

describe('ResumeInput', () => {
  it('loads the sample resume into the paste box and submits it', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<ResumeInput busy={false} onSubmit={onSubmit} />)

    expect(screen.getByRole('button', { name: /Analyse resume/ })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Load sample resume' }))
    expect(screen.getByLabelText('Resume text')).toHaveValue(SAMPLE_RESUME)

    await user.click(screen.getByRole('button', { name: /Analyse resume/ }))
    expect(onSubmit).toHaveBeenCalledWith({ text: SAMPLE_RESUME })
  })

  it('rejects unsupported files', async () => {
    const user = userEvent.setup({ applyAccept: false })
    render(<ResumeInput busy={false} onSubmit={vi.fn()} />)
    await user.upload(screen.getByLabelText('Resume file'), new File(['x'], 'photo.png'))
    expect(screen.getByRole('alert')).toHaveTextContent('Use a PDF, DOCX, TXT or MD file.')
  })
})

describe('ResumeViewer', () => {
  it('highlights exactly the requested range', () => {
    const text = 'Header\nSkills\nReact, TypeScript'
    render(<ResumeViewer text={text} sections={[]} highlight={{ start: 14, end: 19, key: 1 }} onJump={vi.fn()} />)
    expect(screen.getByTestId('highlight')).toHaveTextContent(/^React$/)
  })
})

describe('AnswerText', () => {
  it('turns [n] markers into buttons that jump to the source', async () => {
    const user = userEvent.setup()
    const onCite = vi.fn()
    render(<AnswerText answer="Improved load time by 40% [2]." onCite={onCite} />)
    await user.click(screen.getByRole('button', { name: 'Show source 2' }))
    expect(onCite).toHaveBeenCalledWith(2)
  })
})
