export const workspaceShortcuts = {
  newSave: { code: 'KeyA', label: 'Alt + Shift + A' },
  closeWindow: { code: 'KeyX', label: 'Alt + Shift + X' },
} as const;

export function matchesWorkspaceShortcut(event: KeyboardEvent, action: keyof typeof workspaceShortcuts): boolean {
  return event.code === workspaceShortcuts[action].code && event.altKey && event.shiftKey && !event.metaKey && !event.ctrlKey;
}
