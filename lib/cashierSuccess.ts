import cashierSound from '../assets/sounds/cashier-success.mp3';

let context: AudioContext | undefined;
let decodedSound: Promise<AudioBuffer | undefined> | undefined;

export function prepareCashierSuccess(): (() => void) | undefined {
  try {
    if (!context || context.state === 'closed') {
      context = new AudioContext();
      decodedSound = undefined;
    }

    // Resume during the form submit gesture, before waiting for the write.
    const audio = context;
    const unlocked = audio.state === 'running'
      ? Promise.resolve(true)
      : audio.resume().then(() => true, () => false);

    const sound = decodedSound ??= fetch(cashierSound)
      .then(response => {
        if (!response.ok) throw new Error('Cashier sound unavailable');
        return response.arrayBuffer();
      })
      .then(bytes => audio.decodeAudioData(bytes))
      .catch(() => {
        if (context === audio) decodedSound = undefined;
        return undefined;
      });

    return () => {
      const confirmedAt = performance.now();
      void Promise.all([unlocked, sound]).then(([canPlay, buffer]) => {
        // Skip cues that would arrive after the confirmation moment has passed.
        if (!canPlay || !buffer || audio.state !== 'running' || performance.now() - confirmedAt > 1000) return;
        const source = audio.createBufferSource();
        source.buffer = buffer;
        source.connect(audio.destination);
        source.onended = () => source.disconnect();
        source.start();
      }).catch(() => {});
    };
  } catch {
    return undefined;
  }
}
