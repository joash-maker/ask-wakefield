// Optional research must not hold up an answer the visitor is waiting for.
export async function within(work, ms, fallback) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve(work).catch(() => fallback),
      new Promise((resolve) => { timer = setTimeout(() => resolve(fallback), ms); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
export const budget = (name, standard) =>
  Math.min(Math.max(Number(process.env[name]) || standard, 100), 45000);
