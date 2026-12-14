export function playChime(): void {
  try {
    if (typeof window === "undefined") return;
    const AudioContextCtor = window.AudioContext;
    if (typeof AudioContextCtor !== "function") return;

    const context = new AudioContextCtor();
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.onended = () => {
      void context.close().catch(() => {});
    };
    oscillator.start(now);
    oscillator.stop(now + 0.15);
  } catch {
    // Audio is optional; ignore playback failures.
  }
}
