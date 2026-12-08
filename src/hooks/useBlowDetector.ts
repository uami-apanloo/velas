import { useCallback, useEffect, useRef, useState } from 'react';
import { MicStatus } from '../types/cake';

interface UseBlowDetectorOptions {
  sensitivity: number; // 0.15 (anti-noise / PC) to 1.60 (high)
}

interface UseBlowDetectorResult {
  micStatus: MicStatus;
  errorMessage: string | null;
  blowIntensity: number; // 0..1 filtered blow intensity
  startMic: () => Promise<void>;
  stopMic: () => void;
}

export function useBlowDetector({ sensitivity }: UseBlowDetectorOptions): UseBlowDetectorResult {
  const [micStatus, setMicStatus] = useState<MicStatus>(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return 'unsupported';
    }
    return 'idle';
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [blowIntensity, setBlowIntensity] = useState(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);

  const smoothedLevelRef = useRef(0);
  const sustainGateRef = useRef(0);
  const ambientRmsRef = useRef(0.006);
  const sensitivityRef = useRef(sensitivity);

  useEffect(() => {
    sensitivityRef.current = sensitivity;
  }, [sensitivity]);

  const stopMic = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    smoothedLevelRef.current = 0;
    sustainGateRef.current = 0;
    setBlowIntensity(0);
    setMicStatus((prev) => (prev === 'unsupported' ? 'unsupported' : 'idle'));
  }, []);

  const startMic = useCallback(async () => {
    // If AudioContext already exists and stream is alive, resume on any non-running state (suspended/interrupted on iPadOS)
    const hasLiveTrack = streamRef.current?.getAudioTracks().some((t) => t.readyState === 'live');
    if (audioCtxRef.current && analyserRef.current && hasLiveTrack) {
      if (audioCtxRef.current.state !== 'running') {
        try {
          await audioCtxRef.current.resume();
          if ((audioCtxRef.current.state as string) === 'running') {
            setMicStatus('active');
            setErrorMessage(null);
          }
        } catch {
          // keep suspended
        }
      }
      return;
    }

    // Clean up any stale stream/context before re-initializing
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicStatus('unsupported');
      setErrorMessage('Tu navegador no permite acceso al micrófono.');
      return;
    }

    setErrorMessage(null);
    setMicStatus('requesting');

    try {
      // Keep autoGainControl enabled so distant iPad bezel mics keep usable gain,
      // while disabling noiseSuppression & echoCancellation so breath airflow isn't canceled
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: true,
          },
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

      if (!AudioContextClass) {
        stream.getTracks().forEach((t) => t.stop());
        setMicStatus('unsupported');
        setErrorMessage('Audio Web no disponible en este dispositivo.');
        return;
      }

      const ctx = new AudioContextClass();
      if (ctx.state !== 'running') {
        await ctx.resume().catch(() => {});
      }

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.45;
      source.connect(analyser);

      streamRef.current = stream;
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      ambientRmsRef.current = 0.006;
      smoothedLevelRef.current = 0;
      sustainGateRef.current = 0;

      ctx.onstatechange = () => {
        if (!audioCtxRef.current) return;
        const st = audioCtxRef.current.state as string;
        if (st === 'running') {
          setMicStatus('active');
        } else if (st === 'suspended' || st === 'interrupted') {
          setMicStatus('suspended');
        }
      };

      if (ctx.state !== 'running') {
        setMicStatus('suspended');
        // iPadOS Safari strictly requires touchend / click / keydown for Web Audio unlock
        const resumeOnGesture = () => {
          const activeCtx = audioCtxRef.current;
          if (activeCtx && activeCtx.state !== 'running') {
            activeCtx
              .resume()
              .then(() => {
                if ((activeCtx.state as string) === 'running') {
                  setMicStatus('active');
                }
              })
              .catch(() => {});
          }
          if (!activeCtx || activeCtx.state === 'running') {
            window.removeEventListener('touchend', resumeOnGesture);
            window.removeEventListener('click', resumeOnGesture);
            window.removeEventListener('keydown', resumeOnGesture);
          }
        };
        window.addEventListener('touchend', resumeOnGesture, { passive: true });
        window.addEventListener('click', resumeOnGesture, { passive: true });
        window.addEventListener('keydown', resumeOnGesture, { passive: true });
      } else {
        setMicStatus('active');
      }

      const timeData = new Float32Array(analyser.fftSize);
      const freqData = new Float32Array(analyser.frequencyBinCount);
      const sampleRate = ctx.sampleRate || 48000;
      const binHz = sampleRate / analyser.fftSize;

      // 1. Low wind / breath turbulence band: 20 Hz - 300 Hz
      const windLowStart = Math.max(1, Math.floor(20 / binHz));
      const windLowEnd = Math.min(freqData.length - 1, Math.ceil(300 / binHz));

      // 2. Vocal formant core: 360 Hz - 1400 Hz
      const vocalStart = Math.max(windLowEnd + 1, Math.floor(360 / binHz));
      const vocalEnd = Math.min(freqData.length - 1, Math.ceil(1400 / binHz));

      // 3. Flatness inspection band: 180 Hz - 2400 Hz
      const flatStart = Math.max(1, Math.floor(180 / binHz));
      const flatEnd = Math.min(freqData.length - 1, Math.ceil(2400 / binHz));

      // 4. Air hiss / breath friction band: 1600 Hz - 6500 Hz (strong on iPad bezel mics)
      const hissStart = Math.max(1, Math.floor(1600 / binHz));
      const hissEnd = Math.min(freqData.length - 1, Math.ceil(6500 / binHz));

      // Pitch autocorrelation lags (95 Hz - 420 Hz)
      const minLag = Math.max(20, Math.floor(sampleRate / 420));
      const maxLag = Math.min(700, Math.ceil(sampleRate / 95));

      const startTime = performance.now();
      let lastTime = startTime;

      const sampleLoop = () => {
        if (!analyserRef.current) return;

        if (audioCtxRef.current && audioCtxRef.current.state !== 'running') {
          rafRef.current = requestAnimationFrame(sampleLoop);
          return;
        }

        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        analyserRef.current.getFloatTimeDomainData(timeData);
        analyserRef.current.getFloatFrequencyData(freqData);

        // 1. Zero-mean RMS amplitude
        let mean = 0;
        for (let i = 0; i < timeData.length; i++) {
          mean += timeData[i];
        }
        mean /= timeData.length;

        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const v = timeData[i] - mean;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / timeData.length);

        // 2. Normalized Pitch Autocorrelation (voice/music > 0.45, turbulent blowing < 0.36)
        let maxPeriodicity = 0;
        if (rms > 0.003) {
          const corrLen = 1024;
          let baseEnergy = 0;
          for (let i = 0; i < corrLen; i += 2) {
            const v = timeData[i] - mean;
            baseEnergy += v * v;
          }
          if (baseEnergy > 1e-8) {
            for (let lag = minLag; lag <= maxLag; lag += 2) {
              let cross = 0;
              let shiftedEnergy = 0;
              for (let i = 0; i < corrLen; i += 2) {
                const a = timeData[i] - mean;
                const b = timeData[i + lag] - mean;
                cross += a * b;
                shiftedEnergy += b * b;
              }
              const denom = Math.sqrt(baseEnergy * shiftedEnergy);
              if (denom > 1e-9) {
                const corr = cross / denom;
                if (corr > maxPeriodicity) maxPeriodicity = corr;
              }
            }
          }
        }

        // 3. Linear-Power Spectrum Bands
        let windLowPower = 0;
        for (let i = windLowStart; i <= windLowEnd; i++) {
          const db = Number.isFinite(freqData[i]) ? Math.max(-110, freqData[i]) : -110;
          windLowPower += Math.pow(10, db / 10);
        }
        windLowPower /= Math.max(1, windLowEnd - windLowStart + 1);

        let vocalPower = 0;
        for (let i = vocalStart; i <= vocalEnd; i++) {
          const db = Number.isFinite(freqData[i]) ? Math.max(-110, freqData[i]) : -110;
          vocalPower += Math.pow(10, db / 10);
        }
        vocalPower /= Math.max(1, vocalEnd - vocalStart + 1);

        let flatPowerSum = 0;
        let flatLogSum = 0;
        const flatCount = Math.max(1, flatEnd - flatStart + 1);
        for (let i = flatStart; i <= flatEnd; i++) {
          const db = Number.isFinite(freqData[i]) ? Math.max(-110, freqData[i]) : -110;
          const p = Math.pow(10, db / 10);
          flatPowerSum += p;
          flatLogSum += Math.log(p + 1e-12);
        }
        const flatMean = flatPowerSum / flatCount;
        const flatGeoMean = Math.exp(flatLogSum / flatCount);
        const spectralFlatness = flatGeoMean / Math.max(1e-12, flatMean);

        let hissPower = 0;
        for (let i = hissStart; i <= hissEnd; i++) {
          const db = Number.isFinite(freqData[i]) ? Math.max(-110, freqData[i]) : -110;
          hissPower += Math.pow(10, db / 10);
        }
        hissPower /= Math.max(1, hissEnd - hissStart + 1);

        // 4. Adaptive room baseline
        const elapsed = now - startTime;
        if (elapsed < 500) {
          ambientRmsRef.current = ambientRmsRef.current * 0.8 + rms * 0.2;
        } else if (rms < ambientRmsRef.current * 1.4 && sustainGateRef.current < 0.08) {
          ambientRmsRef.current = ambientRmsRef.current * 0.99 + rms * 0.01;
        }

        // 5. Blow vs Speech/Music/Clap Classifier
        const aperiodicScore =
          maxPeriodicity >= 0.48
            ? 0
            : Math.max(0, Math.min(1, (0.48 - maxPeriodicity) / 0.16));

        const flatnessScore =
          spectralFlatness <= 0.08
            ? 0
            : Math.max(0, Math.min(1, (spectralFlatness - 0.08) / 0.18));

        const windShapeRatio =
          (windLowPower * 1.25 + hissPower * 1.75) / Math.max(1e-10, vocalPower);
        const windShapeScore = Math.max(
          0.45,
          Math.min(1, (Math.log10(windShapeRatio + 1e-4) + 0.95) / 1.25)
        );

        const rawPurity = aperiodicScore * flatnessScore * windShapeScore;
        // Treat rawPurity as a classifier confidence: once confirmed (> 0.38), allow full blow strength
        const classifierGain =
          rawPurity < 0.16 ? 0 : Math.min(1, (rawPurity - 0.14) / 0.26);

        // 6. Sensitivity-scaled RMS threshold (effortless for distant iPad mics at high sensitivity)
        const sens = sensitivityRef.current; // 0.15 .. 1.60
        const tNorm = (1.6 - sens) / 1.45; // 0 at max sensitivity, 1 at min sensitivity
        const minActivationRms = 0.0025 + Math.pow(tNorm, 1.45) * 0.032;
        const ambientMult = 1.32 + tNorm * 0.65;
        const effectiveFloor = Math.max(ambientRmsRef.current * ambientMult, minActivationRms);
        const excessRms = Math.max(0, rms - effectiveFloor);

        // 7. Sustained airflow gate (~90ms continuous blow -> ignores short claps & taps)
        const passesSignature = excessRms > 0.0012 && classifierGain > 0.25;
        if (passesSignature) {
          sustainGateRef.current = Math.min(1, sustainGateRef.current + dt * 9.5);
        } else {
          sustainGateRef.current = Math.max(0, sustainGateRef.current - dt * 5.2);
        }

        const gated = sustainGateRef.current > 0.28 ? sustainGateRef.current : 0;

        // Easy dynamic range so users don't run out of breath when viewing iPad/phone at arm's length
        const fullScaleRms = 0.016 + Math.pow(tNorm, 1.3) * 0.055;
        const normalizedStrength = Math.min(1, excessRms / fullScaleRms);

        const targetBlow = Math.min(1, normalizedStrength * classifierGain * gated * 1.3);

        const alpha = targetBlow > smoothedLevelRef.current ? 0.38 : 0.18;
        smoothedLevelRef.current =
          smoothedLevelRef.current * (1 - alpha) + targetBlow * alpha;

        const cleanLevel = smoothedLevelRef.current < 0.025 ? 0 : smoothedLevelRef.current;
        setBlowIntensity(cleanLevel);

        rafRef.current = requestAnimationFrame(sampleLoop);
      };

      rafRef.current = requestAnimationFrame(sampleLoop);
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicStatus('denied');
        setErrorMessage(
          'Permiso de micrófono denegado. En iPad/Safari revisa Ajustes o toca "Permitir micrófono".'
        );
      } else {
        setMicStatus('denied');
        setErrorMessage('No se pudo acceder al micrófono. Toca "Permitir micrófono" para reintentar.');
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      if (audioCtxRef.current) audioCtxRef.current.close().catch(() => {});
    };
  }, []);

  return {
    micStatus,
    errorMessage,
    blowIntensity,
    startMic,
    stopMic,
  };
}
