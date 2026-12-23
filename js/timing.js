// Kleine Helfer rund ums Warten.
export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function withTimeout(promise, ms, text) {
  let timer;
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(text)), ms); });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}
