import { useEffect, useRef, useState } from "react";

/**
 * Ilovaga kirishdagi logo animatsiyasi. Har ochilishda bir marta o'ynaydi, keyin ilova ochiladi.
 * Brauzer ovozli autoplay'ni bloklasa — ovozsiz o'ynaydi, ovozni yoqish tugmasi chiqadi.
 * Tugash: video tugaganda, "O'tkazib yuborish" bosilganda yoki 10 soniyadan keyin (xavfsizlik uchun).
 */
export function Intro({ onDone }: { onDone: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [leaving, setLeaving] = useState(false);
  const finished = useRef(false);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    setLeaving(true);
    setTimeout(onDone, 450);
  };

  const started = useRef(false);
  useEffect(() => {
    const v = ref.current;
    if (!v || started.current) return;
    started.current = true;
    const tryPlay = async () => {
      try {
        v.muted = false;
        await v.play();
        return;
      } catch (e) {
        if ((e as DOMException).name === "AbortError") return; // boshqa play() o'rnini oldi — normal
      }
      // Ovozli autoplay bloklandi — ovozsiz o'ynatamiz, 
      v.muted = true;
      try {
        await v.play();
      } catch (e) {
        if ((e as DOMException).name !== "AbortError") finish();
      }
    };
    tryPlay();
  }, []);

  useEffect(() => {
    const safety = setTimeout(finish, 10_000);
    return () => clearTimeout(safety);
  }, []);

  return (
    <div className={`intro ${leaving ? "out" : ""}`} onClick={finish} role="presentation">
      <video ref={ref} className="intro-video" src="/intro.mp4" playsInline preload="auto"
        onEnded={finish} onError={finish} aria-label="Avto to'lov logotipi animatsiyasi" />
    </div>
  );
}
