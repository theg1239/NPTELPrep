const patience = 15_000;

/**
 * Reads a JSON file, and fails once nothing has arrived for a while. A dead connection raises no
 * error of its own, and a time limit on the whole file would cut off a slow one that still works.
 */
export async function readJson(address: string, signal?: AbortSignal): Promise<unknown> {
  const stop = new AbortController(),
    quit = () => stop.abort();
  let timer = setTimeout(quit, patience);
  signal?.addEventListener('abort', quit);
  try {
    const response = await fetch(address, { credentials: 'omit', signal: stop.signal });
    if (!response.ok || !response.body) throw new Error('Could not read ' + address);
    const reader = response.body.getReader(),
      decoder = new TextDecoder();
    let text = '';
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      clearTimeout(timer);
      timer = setTimeout(quit, patience);
      text += decoder.decode(part.value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', quit);
  }
}
