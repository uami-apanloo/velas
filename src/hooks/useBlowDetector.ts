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
  const ambientRmsRef = useRef(0.008);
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
    // If AudioContext already exists and is suspended, resume it directly inside user gesture
    if (audioCtxRef.current && analyserRef.current) {
      if (audioCtxRef.current.state === 'suspended') {
        try {
          await audioCtxRef.current.resume();
          setMicStatus('active');
          setErrorMessage(null);
        } catch {
          // keep suspended
        }
      }
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicStatus('unsupported');
      setErrorMessage('Tu navegador no permite acceso al micrófono.');
      return;
    }

    setErrorMessage(null);
    setMicStatus('requesting');

    try {
      // Disable browser noise suppression & AGC so airflow turbulence isn't filtered out
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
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
      if (ctx.state === 'suspended') {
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
      ambientRmsRef.current = 0.008;
      smoothedLevelRef.current = 0;
      sustainGateRef.current = 0;

      if (ctx.state === 'suspended') {
        setMicStatus('suspended');
        const resumeOnGesture = () => {
          if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
            audioCtxRef.current
              .resume()
              .then(() => {
                setMicStatus('active');
              })
              .catch(() => {});
          }
          window.removeEventListener('pointerdown', resumeOnGesture);
          window.removeEventListener('keydown', resumeOnGesture);
        };
        window.addEventListener('pointerdown', resumeOnGesture, { once: true });
        window.addEventListener('keydown', resumeOnGesture, { once: true });
      } else {
        setMicStatus('active');
      }

      const timeData = new Float32Array(analyser.fftSize);
      const freqData = new Float32Array(analyser.frequencyBinCount);
      const sampleRate = ctx.sampleRate || 48000;
      const binHz = sampleRate / analyser.fftSize;

      // 1. Low wind / breath turbulence band: 20 Hz - 280 Hz
      const windLowStart = Math.max(1, Math.floor(20 / binHz));
      const windLowEnd = Math.min(freqData.length - 1, Math.ceil(280 / binHz));

      // 2. Vocal formant core: 360 Hz - 1400 Hz
      const vocalStart = Math.max(windLowEnd + 1, Math.floor(360 / binHz));
      const vocalEnd = Math.min(freqData.length - 1, Math.ceil(1400 / binHz));

      // 3. Flatness inspection band: 180 Hz - 2400 Hz (separates broadband air from harmonic voices/music)
      const flatStart = Math.max(1, Math.floor(180 / binHz));
      const flatEnd = Math.min(freqData.length - 1, Math.ceil(2400 / binHz));

      // 4. Air hiss / breath friction band: 1800 Hz - 6500 Hz
      const hissStart = Math.max(1, Math.floor(1800 / binHz));
      const hissEnd = Math.min(freqData.length - 1, Math.ceil(6500 / binHz));

      // Pitch autocorrelation lags (95 Hz - 420 Hz) to detect speech/singing/music
      const minLag = Math.max(20, Math.floor(sampleRate / 420));
      const maxLag = Math.min(700, Math.ceil(sampleRate / 95));

      const startTime = performance.now();
      let lastTime = startTime;

      const sampleLoop = () => {
        if (!analyserRef.current) return;

        if (audioCtxRef.current?.state === 'suspended') {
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

        // 2. Normalized Pitch Autocorrelation (voice/music > 0.44, turbulent blowing < 0.36)
        let maxPeriodicity = 0;
        if (rms > 0.004) {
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
          windLowPower += Math.pow(10, Math.max(-110, freqData[i]) / 10);
        }
        windLowPower /= Math.max(1, windLowEnd - windLowStart + 1);

        let vocalPower = 0;
        for (let i = vocalStart; i <= vocalEnd; i++) {
          vocalPower += Math.pow(10, Math.max(-110, freqData[i]) / 10);
        }
        vocalPower /= Math.max(1, vocalEnd - vocalStart + 1);

        let flatPowerSum = 0;
        let flatLogSum = 0;
        const flatCount = Math.max(1, flatEnd - flatStart + 1);
        for (let i = flatStart; i <= flatEnd; i++) {
          const p = Math.pow(10, Math.max(-110, freqData[i]) / 10);
          flatPowerSum += p;
          flatLogSum += Math.log(p + 1e-12);
        }
        const flatMean = flatPowerSum / flatCount;
        const flatGeoMean = Math.exp(flatLogSum / flatCount);
        const spectralFlatness = flatGeoMean / Math.max(1e-12, flatMean);

        let hissPower = 0;
        for (let i = hissStart; i <= hissEnd; i++) {
          hissPower += Math.pow(10, Math.max(-110, freqData[i]) / 10);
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
        // a) Periodicity rejection: speech, singing, whistling, and melodic music are strongly periodic
        const aperiodicScore =
          maxPeriodicity >= 0.48
            ? 0
            : Math.max(0, Math.min(1, (0.48 - maxPeriodicity) / 0.18));

        // b) Broadband flatness: blowing has continuous noise across bins (0.12 - 0.65); tonal voices have deep valleys (< 0.08)
        const flatnessScore =
          spectralFlatness <= 0.08
            ? 0
            : Math.max(0, Math.min(1, (spectralFlatness - 0.08) / 0.22));

        // c) Wind shape bonus: blowing adds low turbulence + air hiss vs pure vocal mid-formants
        const windShapeRatio =
          (windLowPower * 1.3 + hissPower * 1.1) / Math.max(1e-10, vocalPower);
        const windShapeScore = Math.max(
          0.35,
          Math.min(1, (Math.log10(windShapeRatio + 1e-4) + 0.8) / 1.3)
        );

        const blowPurity = aperiodicScore * flatnessScore * windShapeScore;

        // 6. Calibrated RMS threshold (works cleanly on both PC & mobile mics without AGC)
        const sens = sensitivityRef.current; // 0.15 .. 1.60
        // At default sens=0.70 -> ~0.020; at min sens=0.15 -> ~0.048; at max sens=1.60 -> ~0.008
        const minActivationRms = 0.008 + Math.pow((1.6 - sens) / 1.45, 1.35) * 0.04;
        const effectiveFloor = Math.max(ambientRmsRef.current * 1.9, minActivationRms);
        const excessRms = Math.max(0, rms - effectiveFloor);

        // 7. Sustained airflow gate (~115ms continuous blow -> ignores short claps & desk knocks)
        const passesSignature = excessRms > 0.0025 && blowPurity > 0.22;
        if (passesSignature) {
          sustainGateRef.current = Math.min(1, sustainGateRef.current + dt * 7.5);
        } else {
          sustainGateRef.current = Math.max(0, sustainGateRef.current - dt * 6.0);
        }

        const gated = sustainGateRef.current > 0.35 ? sustainGateRef.current : 0;

        // Scale intensity cleanly across real blow dynamic range
        const fullScaleRms = 0.085 / Math.max(0.35, sens);
        const normalizedStrength = Math.min(1, excessRms / Math.max(0.018, fullScaleRms));

        const targetBlow = Math.min(1, normalizedStrength * blowPurity * gated * 1.35);

        const alpha = targetBlow > smoothedLevelRef.current ? 0.32 : 0.2;
        smoothedLevelRef.current =
          smoothedLevelRef.current * (1 - alpha) + targetBlow * alpha;

        const cleanLevel = smoothedLevelRef.current < 0.03 ? 0 : smoothedLevelRef.current;
        setBlowIntensity(cleanLevel);

        rafRef.current = requestAnimationFrame(sampleLoop);
      };

      rafRef.current = requestAnimationFrame(sampleLoop);
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicStatus('denied');
        setErrorMessage('Permiso de micrófono denegado. Actívalo en el navegador para poder soplar.');
      } else {
        setMicStatus('denied');
        setErrorMessage('No se pudo acceder al micrófono.');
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
