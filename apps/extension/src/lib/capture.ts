// Capture only on an explicit popup action. Keep the image local until Save.
export async function captureTabPreview(tabId: number, expectedUrl: string) {
  async function verifyTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id !== tabId || tab.url !== expectedUrl || !/^https?:\/\//i.test(expectedUrl)) {
      throw new Error('The tab changed. Reopen Arcivo to capture it.');
    }
    return tab.windowId;
  }
  const windowId = await verifyTab();
  const jpeg = await chrome.tabs.captureVisibleTab(windowId, { format: 'jpeg', quality: 85 });
  await verifyTab();
  const img = new Image();
  img.src = jpeg;
  await img.decode();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Screenshot unavailable.');
  for (const width of [720, 512, 360, 240]) {
    const scale = Math.min(1, width / Math.max(img.width, img.height));
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', 0.77);
    if (data.length <= 65536) return data;
  }
  throw new Error('This screenshot is too large. Try another view.');
}
