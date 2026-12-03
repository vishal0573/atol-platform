import { useEffect, useState } from 'react';

/** Value that follows `value` after `delay` ms of quiet (search boxes, async pickers). */
export function useDebouncedValue<T>(value: T, delay = 400): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return v;
}
