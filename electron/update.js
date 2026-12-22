// Чи є на GitHub новіша версія. Нічого не завантажує й не встановлює: лише каже номер.

const LATEST = 'https://api.github.com/repos/alexbeatnik/gryf/releases/latest';
export const RELEASES_PAGE = 'https://github.com/alexbeatnik/gryf/releases/latest';

const parse = (version) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version ?? '')?.slice(1).map(Number) ?? null;

/** Чи версія a новіша за b. Незрозумілий номер новішим не вважаємо. */
export function isNewer(a, b) {
  const [x, y] = [parse(a), parse(b)];
  if (!x || !y) return false;
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
}

/** «0.2.0», якщо вийшла новіша версія, інакше null. Без інтернету мовчимо: грати це не заважає. */
export async function findUpdate(current, fetch) {
  try {
    const answer = await fetch(LATEST, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'gryf' }, signal: AbortSignal.timeout(10000) });
    if (!answer.ok) return null;
    const { tag_name: tag } = await answer.json();
    return isNewer(tag, current) ? tag.replace(/^v/, '') : null;
  } catch {
    return null;
  }
}
