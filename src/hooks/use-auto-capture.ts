import { useEffect, useRef, useState } from 'react';

interface UseAutoCaptureProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  active: boolean;
  onCapture: () => void;
}

export function useAutoCapture({ videoRef, active, onCapture }: UseAutoCaptureProps) {
  const [autoCaptureEnabled, setAutoCaptureEnabled] = useState(true);
  const [isStable, setIsStable] = useState(false);
  const [progress, setProgress] = useState(0);

  const prevFrame = useRef<Float32Array | null>(null);
  const stableStartTime = useRef<number | null>(null);
  const animationFrameId = useRef<number | null>(null);
  // Store onCapture in a ref so it can be called from the rAF loop
  // without putting it in the effect deps (which would restart the loop on every render)
  const onCaptureRef = useRef(onCapture);
  useEffect(() => { onCaptureRef.current = onCapture; }, [onCapture]);

  const resetAutoCapture = () => {
    setIsStable(false);
    setProgress(0);
    stableStartTime.current = null;
    prevFrame.current = null;
  };

  useEffect(() => {
    if (!active || !autoCaptureEnabled) {
      resetAutoCapture();
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
        animationFrameId.current = null;
      }
      return;
    }

    const width = 40;
    const height = 30;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const tempFrame = new Float32Array(width * height);

    const checkFrame = () => {
      const video = videoRef.current;
      if (!video || video.paused || video.ended || video.videoWidth === 0) {
        animationFrameId.current = requestAnimationFrame(checkFrame);
        return;
      }

      if (ctx) {
        ctx.drawImage(video, 0, 0, width, height);
        const imgData = ctx.getImageData(0, 0, width, height);
        const data = imgData.data;

        let totalDiff = 0;
        let count = 0;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const gray = 0.299 * r + 0.587 * g + 0.114 * b;

          if (prevFrame.current) {
            totalDiff += Math.abs(gray - prevFrame.current[count]);
          }

          tempFrame[count] = gray;
          count++;
        }

        if (!prevFrame.current) {
          prevFrame.current = new Float32Array(width * height);
        }
        prevFrame.current.set(tempFrame);

        const avgDiff = totalDiff / count;
        // Sensitivity threshold: < 2.5 counts hand tremors, > 3.0 allows rapid movement
        const motionThreshold = 2.5;

        const stable = avgDiff < motionThreshold;
        setIsStable(stable);

        if (stable) {
          if (stableStartTime.current === null) {
            stableStartTime.current = performance.now();
          }
          const elapsed = performance.now() - stableStartTime.current;
          const targetDuration = 1500; // Require 1.5 seconds of holding still
          const currentProgress = Math.min(100, Math.round((elapsed / targetDuration) * 100));
          setProgress(currentProgress);

          if (elapsed >= targetDuration) {
            onCaptureRef.current();
            resetAutoCapture();
            return;
          }
        } else {
          stableStartTime.current = null;
          setProgress(0);
        }
      }

      animationFrameId.current = requestAnimationFrame(checkFrame);
    };

    animationFrameId.current = requestAnimationFrame(checkFrame);

    return () => {
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
      }
    };
  // onCapture intentionally omitted — we update it via onCaptureRef instead
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, autoCaptureEnabled, videoRef]);

  return {
    autoCaptureEnabled,
    setAutoCaptureEnabled,
    isStable,
    progress,
    resetAutoCapture
  };
}
