const isMac =
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

const modLabel = isMac ? '⌘' : 'Ctrl+';

const hasPrimaryModifier = (event: KeyboardEvent) => event.metaKey || event.ctrlKey;

export const workspaceShortcuts = {
  newSave: { code: 'KeyJ', label: `${modLabel}J` },
  closeWindow: { code: 'KeyX', label: 'Alt + Shift + X' },
} as const;

export const spotlightShortcutLabel = `${modLabel}H`;
export const settingsShortcutLabel = `${modLabel},`;

export function matchesSpotlightShortcut(event: KeyboardEvent): boolean {
  return (
    event.code === 'KeyH' &&
    hasPrimaryModifier(event) &&
    !event.altKey &&
    !event.shiftKey
  );
}

export function matchesWorkspaceShortcut(event: KeyboardEvent, action: keyof typeof workspaceShortcuts): boolean {
  if (action === 'newSave') {
    return (
      event.code === 'KeyJ' &&
      hasPrimaryModifier(event) &&
      !event.altKey &&
      !event.shiftKey
    );
  }
  return event.code === workspaceShortcuts[action].code && event.altKey && event.shiftKey && !event.metaKey && !event.ctrlKey;
}
