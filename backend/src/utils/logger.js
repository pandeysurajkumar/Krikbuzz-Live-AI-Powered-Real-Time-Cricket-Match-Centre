const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const CURRENT_LEVEL = process.env.LOG_LEVEL ? (LEVELS[process.env.LOG_LEVEL] ?? 20) : 20;

function emit(level, message, meta = {}) {
  if ((LEVELS[level] ?? 20) < CURRENT_LEVEL) return;
  if (process.env.NODE_ENV === 'test' && level !== 'error') return;

  const entry = {
    ts: new Date().toISOString(),
    level,
    msg: message,
    ...meta,
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  debug: (msg, meta) => emit('debug', msg, meta),
  info: (msg, meta) => emit('info', msg, meta),
  warn: (msg, meta) => emit('warn', msg, meta),
  error: (msg, meta) => emit('error', msg, meta),
};
