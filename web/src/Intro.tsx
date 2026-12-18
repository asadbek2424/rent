import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

/**
 * Ilovaga kirishdagi logo animatsiyasi. Har ochilishda bir marta o'ynaydi, keyin ilova ochiladi.
 * Brauzer ovozli autoplay'ni bloklasa — ovozsiz o'ynaydi, ovozni yoqish tugmasi chiqadi.
 * Tugash: video tugaganda, "O'tkazib yuborish" bosilganda yoki 10 soniyadan keyin (xavfsizlik uchun).
 */
export function Intro({ onDone }: { onDone: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(false);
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
      // Ovozli autoplay bloklandi — ovozsiz o'ynatamiz, ovozni tugma bilan yoqish mumkin
      v.muted = true;
      setMuted(true);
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

  const toggleSound = () => {
    const v = ref.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  };

  return (
    <div className={`intro ${leaving ? "out" : ""}`} onClick={finish} role="presentation">
      <video ref={ref} className="intro-video" src="/intro.mp4" playsInline preload="auto"
        onEnded={finish} onError={finish} aria-label="Avto to'lov logotipi animatsiyasi" />
      <div className="intro-bar" onClick={(e) => e.stopPropagation()}>
        <button className="intro-btn" onClick={toggleSound} aria-label={muted ? "Ovozni yoqish" : "Ovozni o'chirish"}>
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        <button className="intro-btn" onClick={finish}>O'tkazib yuborish</button>
      </div>
    </div>
  );
}
