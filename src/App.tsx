import { useRef, useState, useEffect, useCallback } from "react";
import { Analytics } from "@vercel/analytics/react";

function App() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const webcamRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewRef = useRef<HTMLVideoElement | null>(null);
  const canvasStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const animationRef = useRef<number | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const isDrawingRef = useRef(false);
  const pipXRef = useRef(1280 - 150 - 20);
  const pipYRef = useRef(720 - 150 - 20);
  const pipSizeRef = useRef(150);
  const isDraggingRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartYRef = useRef(0);
  const dragStartPipXRef = useRef(0);
  const dragStartPipYRef = useRef(0);

  const pipVideoRef = useRef<HTMLVideoElement | null>(null);

  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [ready, setReady] = useState(false);

  // timer
  useEffect(() => {
    let interval: number;
    if (recording) {
      interval = setInterval(() => setSeconds((s) => s + 1), 1000);
    } else {
      setSeconds(0);
    }
    return () => clearInterval(interval);
  }, [recording]);

  // assign canvas stream to preview video once the element exists
  useEffect(() => {
    if (ready && previewRef.current && canvasStreamRef.current) {
      previewRef.current.srcObject = canvasStreamRef.current;
    }
  }, [ready]);

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60)
      .toString()
      .padStart(2, "0");
    const sec = (s % 60).toString().padStart(2, "0");
    return `${m}:${sec}`;
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !webcamRef.current || !videoRef.current) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);

    const d = pipSizeRef.current,
      cx = pipXRef.current,
      cy = pipYRef.current,
      r = d / 2;

    ctx.save();
    ctx.shadowBlur = 20;
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.beginPath();
    ctx.arc(cx + r, cy + r, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(webcamRef.current, cx, cy, d, d);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx + r, cy + r, r - 1.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }, []);

  const startLoop = useCallback(() => {
    if (!isDrawingRef.current) return;
    draw();
    if (document.visibilityState === "visible") {
      animationRef.current = requestAnimationFrame(startLoop);
    } else {
      timeoutRef.current = setTimeout(
        startLoop,
        1000 / 30,
      ) as unknown as number;
    }
  }, [draw]);

  const handleVisibilityChange = useCallback(() => {
    if (!isDrawingRef.current) return;
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    startLoop();
  }, [startLoop]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLVideoElement>) => {
      if (!previewRef.current || !canvasRef.current) return;
      const rect = previewRef.current.getBoundingClientRect();
      const scaleX = canvasRef.current.width / rect.width;
      const scaleY = canvasRef.current.height / rect.height;
      const cx = (e.clientX - rect.left) * scaleX;
      const cy = (e.clientY - rect.top) * scaleY;
      const r = pipSizeRef.current / 2;
      const dx = cx - (pipXRef.current + r);
      const dy = cy - (pipYRef.current + r);
      if (dx * dx + dy * dy <= r * r) {
        isDraggingRef.current = true;
        dragStartXRef.current = e.clientX;
        dragStartYRef.current = e.clientY;
        dragStartPipXRef.current = pipXRef.current;
        dragStartPipYRef.current = pipYRef.current;
        previewRef.current.setPointerCapture(e.pointerId);
      }
    },
    [],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLVideoElement>) => {
      if (!isDraggingRef.current || !previewRef.current || !canvasRef.current)
        return;
      const rect = previewRef.current.getBoundingClientRect();
      const scaleX = canvasRef.current.width / rect.width;
      const scaleY = canvasRef.current.height / rect.height;
      const deltaX = (e.clientX - dragStartXRef.current) * scaleX;
      const deltaY = (e.clientY - dragStartYRef.current) * scaleY;
      const d = pipSizeRef.current;
      pipXRef.current = Math.max(
        0,
        Math.min(
          dragStartPipXRef.current + deltaX,
          canvasRef.current.width - d,
        ),
      );
      pipYRef.current = Math.max(
        0,
        Math.min(
          dragStartPipYRef.current + deltaY,
          canvasRef.current.height - d,
        ),
      );
    },
    [],
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLVideoElement>) => {
      if (!isDraggingRef.current || !previewRef.current) return;
      isDraggingRef.current = false;
      previewRef.current.releasePointerCapture(e.pointerId);
    },
    [],
  );

  async function startRecording() {
    try {
      const webcamStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: true,
      });
      webcamStreamRef.current = webcamStream;
      if (webcamRef.current) webcamRef.current.srcObject = webcamStream;
    } catch (e) {
      console.error("Webcam error:", e);
      return;
    }

    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        audio: true,
        video: { frameRate: 30 },
      });
      screenStreamRef.current = screenStream;
      if (videoRef.current) videoRef.current.srcObject = screenStream;
    } catch (e) {
      console.error("Screen error:", e);
      webcamStreamRef.current?.getTracks().forEach((t) => t.stop());
      return;
    }

    // wait for both video elements to have actual frames ready
    await Promise.all([
      new Promise<void>((res) => {
        if (!webcamRef.current) return res();
        if (webcamRef.current.readyState >= 2) return res();
        webcamRef.current.onloadeddata = () => res();
      }),
      new Promise<void>((res) => {
        if (!videoRef.current) return res();
        if (videoRef.current.readyState >= 2) return res();
        videoRef.current.onloadeddata = () => res();
      }),
    ]);

    isDrawingRef.current = true;
    document.addEventListener("visibilitychange", handleVisibilityChange);
    startLoop();

    const canvas = canvasRef.current;
    if (!canvas) return;
    const canvasStream = canvas.captureStream(30);

    if (document.pictureInPictureEnabled && webcamStreamRef.current) {
      const videoTrack = webcamStreamRef.current.getVideoTracks()[0]?.clone();
      if (videoTrack) {
        const pipStream = new MediaStream([videoTrack]);
        const pipVideo = document.createElement("video");
        pipVideo.srcObject = pipStream;
        pipVideo.muted = true;
        pipVideo.playsInline = true;
        pipVideo.style.position = "fixed";
        pipVideo.style.top = "0";
        pipVideo.style.left = "0";
        pipVideo.style.width = "1px";
        pipVideo.style.height = "1px";
        pipVideo.style.pointerEvents = "none";
        pipVideoRef.current = pipVideo;
        document.body.appendChild(pipVideo);
        pipVideo.play().then(() => {
          pipVideo.requestPictureInPicture().catch(() => {
            pipVideo.remove();
            pipVideoRef.current = null;
          });
        }).catch(() => {
          pipVideo.remove();
          pipVideoRef.current = null;
        });
      }
    }

    const audioTrack = webcamStreamRef.current?.getAudioTracks()[0];
    if (audioTrack) canvasStream.addTrack(audioTrack);

    // store stream in ref — preview video assigned in useEffect after ready=true mounts it
    canvasStreamRef.current = canvasStream;

    const mimeTypes = [
      "video/mp4;codecs=h264",
      "video/mp4;codecs=avc1",
      "video/mp4",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
    ];
    const mimeType =
      mimeTypes.find((t) => MediaRecorder.isTypeSupported(t)) || "video/webm";
    const ext = mimeType.startsWith("video/mp4") ? "mp4" : "webm";

    chunksRef.current = [];
    const mediaRecorder = new MediaRecorder(canvasStream, { mimeType });
    mediaRecorderRef.current = mediaRecorder;

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };

    mediaRecorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mirror-recording-${Date.now()}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
    };

    mediaRecorder.start(100);
    setRecording(true);
    setReady(true);
  }

  function stopRecording() {
    isDrawingRef.current = false;
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    if (document.pictureInPictureElement) {
      document.exitPictureInPicture().catch(() => {});
    }
    if (pipVideoRef.current) {
      (pipVideoRef.current.srcObject as MediaStream)?.getTracks().forEach((t: MediaStreamTrack) => t.stop());
      pipVideoRef.current.remove();
      pipVideoRef.current = null;
    }
    mediaRecorderRef.current?.stop();
    webcamStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    setRecording(false);
    setReady(false);
  }

  return (
    <div className="h-screen w-screen flex flex-col items-center bg-[#0a0a0a] bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(232,67,45,0.06)_0%,transparent_70%)] py-8 px-6 overflow-hidden">
      {/* hidden elements — decoders only */}
      <canvas ref={canvasRef} width={1280} height={720} className="hidden" />
      <video
        ref={webcamRef}
        autoPlay
        playsInline
        muted
        style={{
          position: "fixed",
          width: 1,
          height: 1,
          opacity: 0,
          pointerEvents: "none",
        }}
      />
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{
          position: "fixed",
          width: 1,
          height: 1,
          opacity: 0,
          pointerEvents: "none",
        }}
      />

      <div
        className="w-full max-w-6xl flex flex-col gap-6 flex-1"
        style={{ height: "calc(100vh - 4rem)" }}
      >
        {/* header */}
        <div className="flex items-center justify-between">
          <div
            className="flex items-center gap-2.5 text-[18px] font-bold tracking-tight text-[#f0ede8]"
            style={{ fontFamily: "Syne, sans-serif" }}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-[#e8432d] shadow-[0_0_12px_rgba(232,67,45,0.4)]" />
            MIR<span style={{ color: "#e8432d" }}>Я</span>OR
          </div>
          {recording && (
            <div className="flex items-center gap-2 font-mono text-[13px] text-[#e8432d] bg-[rgba(232,67,45,0.1)] border border-[rgba(232,67,45,0.2)] px-3 py-1.5 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-[#e8432d] animate-pulse" />
              {formatTime(seconds)}
            </div>
          )}
        </div>

        {/* preview */}
        <div className="w-full flex-1 rounded-2xl overflow-hidden border border-white/[0.07] bg-[#111] min-h-0">
          {ready ? (
            <video
              ref={previewRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              style={{ touchAction: "none" }}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-white/40">
              <span className="text-3xl opacity-30">⏺</span>
              <p className="text-sm">Your recording will appear here</p>
            </div>
          )}
        </div>

        {/* controls */}
        <div className="flex justify-center">
          {!recording ? (
            <button
              onClick={startRecording}
              className="flex items-center gap-2.5 px-8 py-3.5 rounded-full bg-[#e8432d] text-white font-semibold text-[15px] tracking-tight shadow-[0_0_32px_rgba(232,67,45,0.25),0_4px_16px_rgba(0,0,0,0.4)] hover:shadow-[0_0_48px_rgba(232,67,45,0.4)] hover:-translate-y-px transition-all cursor-pointer"
              style={{ fontFamily: "Syne, sans-serif" }}
            >
              <span className="w-2 h-2 rounded-full bg-white" />
              Start Recording
            </button>
          ) : (
            <button
              onClick={stopRecording}
              className="flex items-center gap-2.5 px-8 py-3.5 rounded-full bg-[#1a1a1a] text-[#f0ede8] font-semibold text-[15px] tracking-tight border border-white/[0.07] shadow-[0_4px_16px_rgba(0,0,0,0.3)] hover:-translate-y-px transition-all cursor-pointer"
              style={{ fontFamily: "Syne, sans-serif" }}
            >
              <span className="w-2 h-2 rounded-[2px] bg-[#f0ede8]" />
              Stop & Save
            </button>
          )}
        </div>

        <p className="text-center text-[13px] text-white/40">
          {!recording
            ? "Screen + webcam will be captured together"
            : "Recording in progress — switch tabs freely"}
        </p>
      </div>
      <Analytics />
    </div>
  );
}

export default App;
