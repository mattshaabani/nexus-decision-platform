import { useRef } from "react";

// Keep the retry key local to this mounted form. A confirmed submission
// finishes the operation even if the next submission has identical inputs.
export function useDecisionSubmission<Input, Result>(
  send: (key: string, input: Input) => Promise<Result>,
) {
  const pending = useRef<{ payload: string; key: string } | null>(null);
  return async (input: Input) => {
    const payload = JSON.stringify(input);
    if (pending.current?.payload !== payload) {
      pending.current = { payload, key: crypto.randomUUID() };
    }
    const operation = pending.current;
    const result = await send(operation.key, input);
    if (pending.current === operation) pending.current = null;
    return result;
  };
}
