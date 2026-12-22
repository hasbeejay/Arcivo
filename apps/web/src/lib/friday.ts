import { api } from './api';

// Axios keeps auth refresh and normal HTTP errors on the same path as other requests.
export async function streamReply(
  payload: object,
  signal: AbortSignal,
  update: (text: string) => void,
) {
  let offset = 0;
  let answer = '';
  let partial = false;
  let finished = false;
  let failure = '';

  function read(buffer: string) {
    if (signal.aborted || failure || finished) return;
    let end;
    while ((end = buffer.indexOf('\n', offset)) !== -1) {
      const row = buffer.slice(offset, end);
      offset = end + 1;
      if (!row.trim()) continue;
      try {
        const part = JSON.parse(row);
        if (part.error) { failure = part.error; break; }
        if (part.delta) answer += part.delta;
        if (part.done) { partial = !!part.partial; finished = true; break; }
      } catch {
        failure = 'The reply was interrupted. Please retry.';
        break;
      }
    }
    if (answer) update(answer);
  }

  const result = await api.post('/friday', { ...payload, stream: true }, {
    signal, timeout: 50000, adapter: 'xhr',
    onDownloadProgress: ({ event }) => {
      const xhr = event?.target as XMLHttpRequest | undefined;
      if (xhr?.status === 200) read(xhr.responseText);
    },
  });
  // Empty selections and older servers return a regular JSON response.
  if (typeof result.data?.answer === 'string') return result.data;
  if (typeof result.data === 'string') read(result.data);
  if (failure || !finished || !answer.trim()) {
    throw new Error(failure || 'The reply ended early. Please retry.');
  }
  return { answer: answer.trim(), partial };
}
