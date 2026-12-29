import { useEffect, useRef } from "react";

/** Always holds the value from the newest render, without causing effects to run again. */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}
