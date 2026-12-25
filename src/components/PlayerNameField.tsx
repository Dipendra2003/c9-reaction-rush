import { GUEST, MAX_NICKNAME, playerName } from '../features/event/player'

type PlayerNameFieldProps = Readonly<{
  id: string
  value: string
  onChange: (value: string) => void
  describedBy?: string
}>

export function PlayerNameField({ id, value, onChange, describedBy }: PlayerNameFieldProps) {
  const valid = playerName(value) !== null
  const hintId = `${id}-hint`
  const helperId = `${id}-helper`
  const descriptions = [helperId, describedBy, valid ? undefined : hintId].filter(Boolean).join(' ')

  return (
    <div className="player-name-field">
      <label htmlFor={id}>Nickname <span>(optional)</span></label>
      <input
        id={id}
        value={value}
        placeholder={GUEST}
        maxLength={MAX_NICKNAME}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-invalid={!valid}
        aria-describedby={descriptions}
        onChange={(event) => onChange(event.target.value)}
      />
      <p id={helperId}>Leave blank to play as Guest.</p>
      {!valid && (
        <p id={hintId} role="status">
          Start with a letter or number. Use letters, numbers, spaces, dots, dashes or underscores.
        </p>
      )}
    </div>
  )
}