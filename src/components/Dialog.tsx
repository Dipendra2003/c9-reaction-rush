import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface DialogProps {
  title: string
  children: ReactNode
  onDismiss: () => void
}

export function Dialog({ title, children, onDismiss }: DialogProps) {
  const id = useId()
  const ref = useRef<HTMLDialogElement>(null)
  // Close while the dialog is still attached so the browser restores focus.
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={onDismiss}
      onClick={(event) => { if (event.target === event.currentTarget) onDismiss() }}
    >
      <div className="dialog-content">
        <div className="flex items-center justify-between gap-4">
          <h2 id={id} className="display text-3xl">{title}</h2>
          <button type="button" aria-label="Close" className="icon-button" onClick={onDismiss}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
