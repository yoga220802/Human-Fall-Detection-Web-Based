"use client";

import { ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import { inferenceApi, type BackendStatus } from "@/lib/api";
import { runtimeConfig } from "@/lib/config";

type ViewMode = "rgb" | "skeleton" | "side-by-side";
type BackendState = "checking" | "online" | "offline";
type RealtimeState = "idle" | "connecting" | "connected" | "error";
type CameraOption = { deviceId: string; label: string };

const modes: { id: ViewMode; label: string; description: string }[] = [
  { id: "rgb", label: "RGB", description: "Raw camera feed" },
  { id: "skeleton", label: "Skeleton", description: "Privacy-first pose" },
  { id: "side-by-side", label: "Side-by-side", description: "Compare both feeds" },
];

function SignalIcon({ active }: { active?: boolean }) {
  return <span className={`inline-block h-2.5 w-2.5 rounded-full ${active ? "bg-emerald-300 shadow-[0_0_14px_#6ef0ab]" : "bg-rose-400"}`} />;
}

function CameraGlyph() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="1.7"><path d="M4 7.5h11.8A2.2 2.2 0 0 1 18 9.7v6.6a2.2 2.2 0 0 1-2.2 2.2H4A2.2 2.2 0 0 1 1.8 16.3V9.7A2.2 2.2 0 0 1 4 7.5Z"/><path d="m18 11 4.2-2.4v8.8L18 15"/><path d="m8.6 7.5 1-2h4.8l1 2"/></svg>;
}

function UploadGlyph() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="1.7"><path d="M12 15V3m0 0 4 4m-4-4L8 7"/><path d="M4 14v5.2A1.8 1.8 0 0 0 5.8 21h12.4a1.8 1.8 0 0 0 1.8-1.8V14"/></svg>;
}

function SkeletonPreview() {
  return (
    <div className="pointer-events-none absolute inset-0 opacity-75">
      <svg viewBox="0 0 560 390" className="h-full w-full" fill="none">
        <path d="M282 74 266 135 219 178 238 233 208 306M266 135l56 42-13 65 44 69M238 233l71 9" stroke="#90f5c1" strokeWidth="3" strokeLinecap="round" />
        {[[282, 55], [282, 74], [266, 135], [219, 178], [322, 177], [238, 233], [309, 242], [208, 306], [353, 311]].map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="7" fill="#d4ffe7" stroke="#183d32" strokeWidth="3" />)}
      </svg>
    </div>
  );
}

function MetricCard({ label, value, unit, accent }: { label: string; value: string; unit: string; accent: string }) {
  return <div className="rounded-2xl border border-white/[.08] bg-white/[.035] p-4">
    <p className="text-xs font-medium uppercase tracking-[.12em] text-slate-400">{label}</p>
    <p className={`mt-2 text-2xl font-semibold tracking-tight ${accent}`}>{value}<span className="ml-1 text-sm font-normal text-slate-400">{unit}</span></p>
  </div>;
}

export function FallDetectionDashboard() {
  const [mode, setMode] = useState<ViewMode>("skeleton");
  const [backend, setBackend] = useState<BackendState>("checking");
  const [backendInfo, setBackendInfo] = useState<BackendStatus | null>(null);
  const [realtime, setRealtime] = useState<RealtimeState>("idle");
  const [sourceLabel, setSourceLabel] = useState("No input selected");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState("");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  const checkBackend = useCallback(async () => {
    setBackend("checking");
    try {
      const [health, status] = await Promise.all([inferenceApi.health(), inferenceApi.status().catch(() => null)]);
      if (health.status !== "ok") throw new Error("Backend degraded");
      setBackendInfo(status);
      setBackend("online");
    } catch {
      setBackendInfo(null);
      setBackend("offline");
    }
  }, []);

  const loadCameras = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) {
      setCameraError("Camera selection is not supported by this browser.");
      return;
    }

    try {
      const videoInputs = (await navigator.mediaDevices.enumerateDevices())
        .filter((device) => device.kind === "videoinput")
        .map((device, index) => ({
          deviceId: device.deviceId,
          label: device.label || `Camera ${index + 1}`,
        }));
      setCameras(videoInputs);
      setSelectedCameraId((current) => current || videoInputs[0]?.deviceId || "");
      setCameraError(videoInputs.length ? null : "No camera was detected.");
    } catch {
      setCameraError("Unable to read the available cameras.");
    }
  }, []);

  useEffect(() => { void checkBackend(); }, [checkBackend]);
  useEffect(() => {
    void loadCameras();
    navigator.mediaDevices?.addEventListener("devicechange", loadCameras);
    return () => navigator.mediaDevices?.removeEventListener("devicechange", loadCameras);
  }, [loadCameras]);
  useEffect(() => {
    if (stream && videoRef.current) {
      videoRef.current.srcObject = stream;
      void videoRef.current.play();
    }
  }, [stream]);
  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    wsRef.current?.close();
  }, []);

  const startCamera = async () => {
    try {
      setCameraError(null);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: selectedCameraId ? { deviceId: { exact: selectedCameraId } } : { facingMode: "user" },
        audio: false,
      });
      streamRef.current = nextStream;
      setStream(nextStream);
      setVideoUrl(null);
      const activeCameraId = nextStream.getVideoTracks()[0]?.getSettings().deviceId;
      if (activeCameraId) setSelectedCameraId(activeCameraId);
      void loadCameras();
      setSourceLabel(cameras.find((camera) => camera.deviceId === activeCameraId)?.label ?? "Live camera");
    } catch {
      setSourceLabel("Camera permission is required");
      setCameraError("Allow camera access, then select a camera and try again.");
    }
  };

  const handleUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    setStream(null);
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    setSourceLabel(file.name);
  };

  const startRealtime = async () => {
    if (backend !== "online") { void checkBackend(); return; }
    setRealtime("connecting");
    try {
      const session = await inferenceApi.createSession({ mode });
      const socket = new WebSocket(inferenceApi.websocketUrl(session.id, session.websocketPath));
      wsRef.current = socket;
      socket.onopen = () => setRealtime("connected");
      socket.onerror = () => setRealtime("error");
      socket.onclose = () => setRealtime((current) => current === "error" ? current : "idle");
    } catch {
      setRealtime("error");
    }
  };

  const stopRealtime = () => {
    wsRef.current?.close();
    wsRef.current = null;
    setRealtime("idle");
  };

  const showingSkeleton = mode === "skeleton" || mode === "side-by-side";
  const isRunning = realtime === "connected";
  const buttonText = backend !== "online" ? "Check backend" : isRunning ? "Stop detection" : realtime === "connecting" ? "Connecting…" : "Start detection";

  return (
    <main className="mx-auto min-h-screen max-w-[1600px] px-4 py-5 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 border-b border-white/[.08] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-300 text-slate-950 shadow-[0_0_30px_rgba(110,240,171,.25)]"><CameraGlyph /></div>
          <div><h1 className="text-lg font-semibold tracking-tight">FallGuard <span className="font-normal text-slate-400">/ Privacy Vision</span></h1><p className="text-xs text-slate-500">Realtime fall-detection workspace</p></div>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-full border border-white/[.1] bg-white/[.035] px-3 py-1.5 text-xs text-slate-400">Prototype dashboard</span>
          <button onClick={() => void checkBackend()} className="flex items-center gap-2 rounded-full border border-white/[.1] bg-white/[.035] px-3 py-1.5 text-xs text-slate-300 transition hover:border-white/[.22]">
            <SignalIcon active={backend === "online"} /> {backend === "checking" ? "Checking backend" : backend === "online" ? "Backend online" : "Backend offline"}
          </button>
        </div>
      </header>

      <section className="grid gap-5 py-6 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="space-y-5">
          <div className="overflow-hidden rounded-3xl border border-white/[.09] bg-[#0c1119] shadow-glow">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.08] px-5 py-4">
              <div><p className="font-medium">Inference monitor</p><p className="mt-0.5 text-xs text-slate-500">{sourceLabel} · {modes.find((item) => item.id === mode)?.description}</p></div>
              <span className={`rounded-full px-3 py-1 text-xs font-medium ${isRunning ? "bg-emerald-300/15 text-emerald-200" : "bg-slate-700/40 text-slate-400"}`}>{isRunning ? "● Live processing" : "○ Standby"}</span>
            </div>
            <div className="grid-pattern relative aspect-video min-h-[300px] overflow-hidden bg-[#111722]">
              {(stream || videoUrl) ? <video ref={videoRef} src={videoUrl ?? undefined} muted playsInline controls={Boolean(videoUrl)} className="absolute inset-0 h-full w-full object-cover" /> : <div className="absolute inset-0 flex flex-col items-center justify-center text-center"><div className="mb-4 grid h-16 w-16 place-items-center rounded-2xl border border-white/[.08] bg-white/[.04] text-slate-400"><CameraGlyph /></div><p className="text-sm font-medium text-slate-300">Select a camera or upload a recording</p><p className="mt-1 text-xs text-slate-500">Your video stays in this browser until sent to an inference backend.</p></div>}
              {showingSkeleton && <SkeletonPreview />}
              <div className="absolute left-4 top-4 flex items-center gap-2 rounded-lg border border-white/[.1] bg-slate-950/70 px-2.5 py-1.5 text-xs backdrop-blur"><SignalIcon active={isRunning}/>{isRunning ? "Analyzing pose" : "Preview"}</div>
              {mode === "side-by-side" && <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-white/40"><span className="absolute left-3 top-14 rounded bg-slate-950/70 px-2 py-1 text-[10px] text-slate-300">Skeleton</span></div>}
              <div className="absolute bottom-4 right-4 rounded-lg border border-white/[.1] bg-slate-950/70 px-2.5 py-1.5 text-xs text-slate-300 backdrop-blur">Privacy mode: {mode === "rgb" ? "off" : "on"}</div>
            </div>
            <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex min-w-[190px] items-center gap-2 rounded-xl border border-white/[.08] bg-black/20 px-3 text-sm text-slate-300">
                  <CameraGlyph />
                  <select aria-label="Choose camera" value={selectedCameraId} onChange={(event) => setSelectedCameraId(event.target.value)} className="h-10 min-w-0 flex-1 cursor-pointer appearance-none bg-transparent pr-1 text-sm outline-none">
                    {cameras.length === 0 ? <option value="">No camera found</option> : cameras.map((camera) => <option key={camera.deviceId} value={camera.deviceId} className="bg-slate-900">{camera.label}</option>)}
                  </select>
                </label>
                <button onClick={() => void loadCameras()} title="Refresh camera list" className="rounded-xl bg-white/[.05] px-3 py-2.5 text-xs text-slate-400 transition hover:bg-white/[.1]">Refresh</button>
                <button onClick={() => void startCamera()} className="inline-flex items-center gap-2 rounded-xl bg-white/[.08] px-3.5 py-2.5 text-sm text-slate-200 transition hover:bg-white/[.14]"><CameraGlyph />Use camera</button>
                <button onClick={() => uploadRef.current?.click()} className="inline-flex items-center gap-2 rounded-xl bg-white/[.05] px-3.5 py-2.5 text-sm text-slate-300 transition hover:bg-white/[.1]"><UploadGlyph />Upload video</button>
                <input ref={uploadRef} onChange={handleUpload} accept="video/*" type="file" className="hidden" />
              </div>
              <button onClick={isRunning ? stopRealtime : () => void startRealtime()} disabled={realtime === "connecting"} className="rounded-xl bg-emerald-300 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-200 disabled:cursor-wait disabled:opacity-60">{buttonText}</button>
            </div>
            {cameraError && <p className="px-4 pb-4 text-xs text-amber-200/80">{cameraError}</p>}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <MetricCard label="Pipeline FPS" value={isRunning ? "24.8" : "—"} unit="fps" accent="text-emerald-200" />
            <MetricCard label="End-to-end latency" value={isRunning ? "82" : "—"} unit="ms" accent="text-sky-200" />
            <MetricCard label="Fall probability" value={isRunning ? "0.04" : "—"} unit="" accent="text-violet-200" />
          </div>
        </div>

        <aside className="space-y-5">
          <section className="rounded-3xl border border-white/[.09] bg-white/[.03] p-5">
            <p className="text-xs font-medium uppercase tracking-[.14em] text-slate-500">Output mode</p>
            <div className="mt-4 space-y-2">{modes.map((item) => <button key={item.id} onClick={() => setMode(item.id)} className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${mode === item.id ? "border-emerald-300/35 bg-emerald-300/[.09]" : "border-transparent bg-white/[.025] hover:bg-white/[.06]"}`}><span><span className="block text-sm font-medium">{item.label}</span><span className="mt-0.5 block text-xs text-slate-500">{item.description}</span></span><span className={`h-2.5 w-2.5 rounded-full ${mode === item.id ? "bg-emerald-300" : "bg-slate-600"}`}/></button>)}</div>
          </section>

          <section className="rounded-3xl border border-white/[.09] bg-white/[.03] p-5">
            <div className="flex items-center justify-between"><p className="text-xs font-medium uppercase tracking-[.14em] text-slate-500">Inference target</p><span className="text-[11px] text-slate-500">environment-based</span></div>
            <p className="mt-3 break-all rounded-xl bg-black/20 px-3 py-2 text-xs text-slate-300">{runtimeConfig.apiBaseUrl}</p>
            <div className="mt-4 space-y-3 text-sm"><div className="flex justify-between"><span className="text-slate-500">Connection</span><span className={backend === "online" ? "text-emerald-200" : "text-rose-300"}>{backend === "online" ? "Available" : backend === "checking" ? "Checking" : "Unavailable"}</span></div><div className="flex justify-between"><span className="text-slate-500">Device</span><span className="text-slate-300">{backendInfo?.device ?? "—"}</span></div><div className="flex justify-between"><span className="text-slate-500">Model</span><span className="text-slate-300">{backendInfo?.model ?? "—"}</span></div></div>
            <p className="mt-4 border-t border-white/[.07] pt-4 text-xs leading-relaxed text-slate-500">Set <code className="text-slate-400">NEXT_PUBLIC_API_BASE_URL</code> to redirect this UI to your laptop, RTX 5050 PC, or cloud backend.</p>
          </section>

          <section className="rounded-3xl border border-violet-300/15 bg-violet-400/[.055] p-5"><p className="text-sm font-medium text-violet-100">Realtime channel</p><p className="mt-1 text-xs leading-relaxed text-violet-200/60">REST creates the session; WebSocket streams frames and inference events. This is intentionally inactive until FastAPI is connected.</p><div className="mt-3 flex items-center gap-2 text-xs text-violet-200"><span className={`h-1.5 w-1.5 rounded-full ${realtime === "connected" ? "bg-emerald-300" : realtime === "error" ? "bg-rose-300" : "bg-violet-200/60"}`}/>{realtime === "connected" ? "WebSocket connected" : realtime === "connecting" ? "Opening channel" : realtime === "error" ? "Could not connect" : "Awaiting session"}</div></section>
        </aside>
      </section>

      <footer className="border-t border-white/[.08] py-5 text-xs text-slate-600">FallGuard prototype · Frontend only · Camera access is requested locally by your browser.</footer>
    </main>
  );
}
