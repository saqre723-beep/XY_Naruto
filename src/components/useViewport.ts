import { useEffect, useState } from "react";

export interface Insets {
  t: number;
  r: number;
  b: number;
  l: number;
}

const read = () => {
  const vv = window.visualViewport;
  return { w: Math.round(vv?.width ?? window.innerWidth), h: Math.round(vv?.height ?? window.innerHeight) };
};

/** Live viewport size (visualViewport aware) */
export function useViewport() {
  const [vp, setVp] = useState(read);
  useEffect(() => {
    const on = () => setVp(read());
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    window.visualViewport?.addEventListener("resize", on);
    return () => {
      window.removeEventListener("resize", on);
      window.removeEventListener("orientationchange", on);
      window.visualViewport?.removeEventListener("resize", on);
    };
  }, []);
  return vp;
}

/** Measures env(safe-area-inset-*) through a hidden probe element */
export function useSafeInsets(): Insets {
  const [ins, setIns] = useState<Insets>({ t: 0, r: 0, b: 0, l: 0 });
  useEffect(() => {
    const probe = document.createElement("div");
    probe.style.cssText =
      "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);";
    document.body.appendChild(probe);
    const measure = () => {
      const cs = getComputedStyle(probe);
      setIns({
        t: parseFloat(cs.paddingTop) || 0,
        r: parseFloat(cs.paddingRight) || 0,
        b: parseFloat(cs.paddingBottom) || 0,
        l: parseFloat(cs.paddingLeft) || 0,
      });
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
      probe.remove();
    };
  }, []);
  return ins;
}

export function isPortraitNarrow(w: number, h: number): boolean {
  return w < h && w < 820;
}
