"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
// Visual-only: no routing interception, keys, timers, scroll/focus changes or state remounts.
export function RouteTransition() {
  const path = usePathname();
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let last: HTMLElement | null = null,
      animation: Animation | undefined;
    const enter = () => {
      const main = document.querySelector<HTMLElement>("main");
      if (!main || main === last) return;
      last = main;
      animation?.cancel();
      main.dataset.routeContent = path;
      if (motion.matches || !main.animate) return;
      animation = main.animate(
        [
          { opacity: 0.35, transform: "translateY(8px)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        { duration: 250, easing: "ease-out" },
      );
      animation.id = "lb-route-enter";
    };
    enter();
    // A guarded/authenticated workspace can mount its main after identity loads.
    const observer = new MutationObserver(enter);
    observer.observe(document.body, { childList: true, subtree: true });
    const stop = () => animation?.cancel();
    motion.addEventListener("change", stop);
    return () => {
      observer.disconnect();
      animation?.cancel();
      motion.removeEventListener("change", stop);
    };
  }, [path]);
  return null;
}
