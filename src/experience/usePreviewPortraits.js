import { useEffect, useRef } from "react";
import { reviewRequest, savedReviewToken } from "../review/reviewApi.js";

export function usePreviewPortraits() {
  const cache = useRef(new Map());
  const owner = useRef("");
  const pending = useRef(null);

  function cancel() {
    pending.current?.abort();
    pending.current = null;
  }
  function clear() {
    for (const pair of cache.current.values()) {
      URL.revokeObjectURL(pair.input);
      URL.revokeObjectURL(pair.output);
    }
    cache.current.clear();
  }
  useEffect(() => () => { cancel(); clear(); }, []);

  async function load(treatment) {
    cancel();
    const token = savedReviewToken();
    if (owner.current !== token) {
      clear();
      owner.current = token;
    }
    if (!token) throw new Error("Sign in to Portrait Review to preview saved portraits.");
    if (cache.current.has(treatment)) return cache.current.get(treatment);

    const controller = new AbortController();
    pending.current = controller;
    const options = { signal: controller.signal };
    try {
      const response = await reviewRequest(`/preview/${treatment}`, token, options);
      const {id, shareUrl, compositionVersion} = await response.json();
      const asset = async kind => (await reviewRequest(`/${id}/assets/${kind}`, token, options)).blob();
      const [input, output] = await Promise.all([asset("input"), asset(compositionVersion ? "composition" : "output")]);
      controller.signal.throwIfAborted();
      const pair = {id, shareUrl, compositionVersion, input:URL.createObjectURL(input), output:URL.createObjectURL(output)};
      cache.current.set(treatment, pair);
      return pair;
    } finally {
      controller.abort();
      if (pending.current === controller) pending.current = null;
    }
  }
  return {load, cancel};
}
