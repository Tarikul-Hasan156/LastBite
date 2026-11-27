"use client";
import { useRef, useEffect, useState } from "react";
export function QRScanner({
  onRead,
  onError,
}: {
  onRead: (value: string) => void;
  onError: (value: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null),
    read = useRef(onRead),
    fail = useRef(onError);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    read.current = onRead;
    fail.current = onError;
  }, [onRead, onError]);
  useEffect(() => {
    let stopped = false,
      stream: MediaStream | undefined,
      timer: ReturnType<typeof setTimeout>;
    type Detector = {
      detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
    };
    const DetectorClass = (
      globalThis as unknown as {
        BarcodeDetector?: new (options: { formats: string[] }) => Detector;
      }
    ).BarcodeDetector;
    async function start() {
      if (!DetectorClass || !navigator.mediaDevices?.getUserMedia) {
        fail.current(
          "Camera QR scanning is unavailable. Enter the manual pickup code instead.",
        );
        return;
      }
      try {
        const detector = new DetectorClass({ formats: ["qr_code"] });
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (video.current) {
          video.current.srcObject = stream;
          await video.current.play();
          if (!stopped) setReady(true);
        }
        async function scan() {
          if (stopped) return;
          try {
            if (video.current && video.current.readyState >= 2) {
              const found = await detector.detect(video.current);
              if (stopped) return;
              if (found[0]) {
                read.current(found[0].rawValue);
                return;
              }
            }
          } catch {}
          timer = setTimeout(() => void scan(), 300);
        }
        void scan();
      } catch {
        if (!stopped)
          fail.current(
            "Unable to access the camera. Enter the manual pickup code instead.",
          );
      }
    }
    void start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return (
    <div className="sf-scanner">
      <video
        ref={video}
        playsInline
        muted
        className="pickup-camera"
        aria-label="QR camera preview"
      />
      <p role="status">
        {ready
          ? "Scanning live. Align the customer’s QR code within the camera preview."
          : "Requesting camera access…"}
      </p>
    </div>
  );
}
