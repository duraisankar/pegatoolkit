/**
 * A key that is held down comes again and again, and each time would send the
 * request again once the last answer is there.
 */

/** Whether Ctrl+Enter was pressed, and not only held. */
export const sends = (e: KeyboardEvent) => isSendKey(e) && !e.repeat
export const isSendKey = (e: KeyboardEvent) => e.key === 'Enter' && (e.ctrlKey || e.metaKey)
/** For a form with a button that sends: Enter in a field or on the button counts once. */
export const onlyOnce = (e: KeyboardEvent) => void (e.key === 'Enter' && e.repeat && e.preventDefault())
