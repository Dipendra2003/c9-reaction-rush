interface SwitchProps {
  label: string
  description: string
  checked: boolean
  onChange: (checked: boolean) => void
}

export function Switch({ label, description, checked, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="switch-row flex w-full items-center justify-between gap-6 text-left"
    >
      <span>
        <span className="block font-semibold">{label}</span>
        <span className="text-muted mt-1 block text-sm">{description}</span>
      </span>
      <span aria-hidden="true" className="switch-track" />
    </button>
  )
}
