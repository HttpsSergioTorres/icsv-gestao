"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Pause, Play, Radio, Settings, Volume2 } from "lucide-react";
import type { RadioSettings, RadioStation } from "@/lib/domain/radio";
import { api, ApiError, messageOf } from "./client-api";
import { AccessDenied } from "./gestao-shell";
import { Empty, LoadError, Loading } from "./painel";

type Playback = "ready" | "connecting" | "playing" | "paused" | "error";

const playbackMessages = {
  ready: "",
  connecting: "Conectando à transmissão…",
  playing: "Ao vivo",
  paused: "Reprodução pausada.",
  error: "Não foi possível ouvir a rádio. Confira sua conexão e tente novamente.",
} satisfies Record<Playback, string>;

function useRadioData<T>(endpoint: string, refreshWhenVisible = false) {
  const [data, setData] = useState<T>();
  const [failure, setFailure] = useState<unknown>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let pending: AbortController | undefined;
    let loaded = false;

    function load() {
      if (pending) return;
      const controller = new AbortController();
      pending = controller;
      api<T>(endpoint, { signal: controller.signal })
        .then((result) => {
          if (controller.signal.aborted) return;
          if (result === undefined) throw new Error("A rádio retornou uma resposta inválida.");
          loaded = true;
          setData(result);
          setFailure(undefined);
        })
        .catch((error: unknown) => {
          const accessDenied = error instanceof ApiError && (error.status === 401 || error.status === 403);
          if (!controller.signal.aborted && (!loaded || accessDenied)) setFailure(error);
        })
        .finally(() => { pending = undefined; });
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") load();
    }

    load();
    if (refreshWhenVisible) document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      pending?.abort();
      if (refreshWhenVisible) document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [endpoint, attempt, refreshWhenVisible]);

  function reload() {
    setData(undefined);
    setFailure(undefined);
    setAttempt((current) => current + 1);
  }

  return {
    data, reload,
    error: failure ? messageOf(failure) : "",
    restricted: failure instanceof ApiError && failure.status === 403,
  };
}

function releaseSource(audio: HTMLAudioElement | null) {
  if (!audio?.hasAttribute("src")) return;
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
}

function RadioPlayer({ station, preview = false }: { station: RadioStation; preview?: boolean }) {
  const [playback, setPlayback] = useState<Playback>("ready");
  const [volume, setVolume] = useState(100);
  const player = useRef<HTMLAudioElement>(null);
  const attempt = useRef(0);
  const playingRequested = useRef(false);
  const deadline = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const audio = player.current;
    return () => {
      playingRequested.current = false;
      clearTimeout(deadline.current);
      releaseSource(audio);
    };
  }, []);

  function stop(next: "paused" | "error") {
    playingRequested.current = false;
    clearTimeout(deadline.current);
    releaseSource(player.current);
    setPlayback(next);
  }

  function waiting() {
    if (!playingRequested.current) return;
    clearTimeout(deadline.current);
    deadline.current = setTimeout(() => stop("error"), 18_000);
    setPlayback("connecting");
  }

  function play() {
    const audio = player.current;
    if (!audio) return;
    const currentAttempt = ++attempt.current;
    playingRequested.current = true;
    audio.src = station.streamUrl;
    waiting();
    void audio.play().catch(() => {
      if (playingRequested.current && attempt.current === currentAttempt) stop("error");
    });
  }

  const active = playback === "playing" || playback === "connecting";
  const actionLabel = playback === "error" ? "Tentar novamente"
    : playback === "connecting" ? "Cancelar conexão" : active ? "Pausar" : preview ? "Testar transmissão" : "Ouvir agora";
  const description = preview ? "O teste usa o último endereço salvo." : station.description;
  const playbackMessage = preview && playback === "playing" ? "Áudio do teste em reprodução." : playbackMessages[playback];

  return <section className="radio-player" aria-labelledby="radio-station-name">
    <div className="radio-player-heading">
      <Radio className="radio-emblem" size={52} strokeWidth={1.7} aria-hidden="true" />
      <div>
        <h2 id="radio-station-name">{preview ? "Teste da transmissão" : station.name}</h2>
        {description && <p>{description}</p>}
      </div>
    </div>
    <audio ref={player} preload="none" aria-hidden="true"
      onPlaying={() => {
        if (!playingRequested.current) return;
        clearTimeout(deadline.current);
        setPlayback("playing");
      }}
      onWaiting={waiting}
      onPause={() => { if (playingRequested.current) stop("paused"); }}
      onEnded={() => { if (playingRequested.current) stop("error"); }}
      onError={() => { if (playingRequested.current) stop("error"); }} />
    <div className="radio-player-controls">
      <button className="btn btn-primary radio-play" type="button"
        onClick={() => active ? stop("paused") : play()}>
        {active ? <Pause size={21} aria-hidden="true" /> : <Play size={21} aria-hidden="true" />}
        {actionLabel}
      </button>
      <label className="radio-volume">
        <span><Volume2 size={18} aria-hidden="true" /> Volume</span>
        <input type="range" min={0} max={100} value={volume} aria-valuetext={`${volume}%`}
          onChange={(event) => {
            const next = event.currentTarget.valueAsNumber;
            if (player.current) player.current.volume = next / 100;
            setVolume(next);
          }} />
      </label>
    </div>
    <p className="radio-playback-message" role="status">{playbackMessage}</p>
  </section>;
}

export function RadioPage({ canManage }: { canManage: boolean }) {
  const { data, error, reload, restricted } = useRadioData<{ station: RadioStation | null }>("/api/radio", true);

  if (restricted) return <AccessDenied />;
  return <div className="radio-area">
    <header className="module-heading radio-heading">
      <h1>Rádio Web</h1>
      {canManage && <Link href="/radio/configuracao" className="btn btn-secondary">
        <Settings size={18} aria-hidden="true" /> Configurar rádio
      </Link>}
    </header>
    {error ? <LoadError error={error} retry={reload} /> : !data ? <Loading /> : data.station?.enabled ?
      <RadioPlayer station={data.station} key={data.station.streamUrl} /> :
      <Empty title="Rádio indisponível" description="A transmissão ainda não está disponível. Volte mais tarde para ouvir." />}
  </div>;
}

function RadioSettingsForm({ settings, reload }: { settings: RadioSettings; reload: () => void }) {
  const [draft, setDraft] = useState(settings);
  const [stored, setStored] = useState(settings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [conflict, setConflict] = useState(false);

  function edit(fields: Partial<RadioStation>) {
    setDraft((current) => ({ ...current, ...fields }));
    setSaved(false);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || conflict) return;
    setBusy(true);
    setSaved(false);
    setError("");
    try {
      const response = await api<{ settings: RadioSettings }>("/api/radio/configuracao", {
        method: "PUT", body: JSON.stringify(draft),
      });
      setDraft(response.settings);
      setStored(response.settings);
      setSaved(true);
    } catch (failure) {
      setConflict(failure instanceof ApiError && failure.status === 409);
      setError(messageOf(failure, "Não foi possível salvar a configuração da rádio."));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <form className="radio-settings" onSubmit={save}>
      <fieldset disabled={busy}>
        <label>Nome da emissora<input name="name" required maxLength={100} value={draft.name}
          onChange={(event) => edit({ name: event.target.value })} /></label>
        <label>Descrição<textarea name="description" maxLength={500} rows={4} value={draft.description}
          onChange={(event) => edit({ description: event.target.value })} /></label>
        <label>URL HTTPS da transmissão<input name="streamUrl" type="url" inputMode="url" maxLength={2048}
          required={draft.enabled} aria-describedby="radio-stream-help" value={draft.streamUrl}
          onChange={(event) => edit({ streamUrl: event.target.value })} /></label>
        <p id="radio-stream-help" className="radio-help">
          Use a URL direta de áudio MP3 ou AAC do provedor, com HTTPS. Use um endereço de reprodução público, sem senhas ou tokens privados.
        </p>
        <label className="radio-switch"><input name="enabled" type="checkbox" checked={draft.enabled}
          onChange={(event) => edit({ enabled: event.target.checked })} /> Disponibilizar a rádio para os membros</label>
      </fieldset>
      <div className="radio-feedback">
        {saved && <p className="success-banner" role="status">Configurações da rádio salvas.</p>}
        {error && <p className="alert" role="alert">{error}</p>}
        {conflict && <p className="radio-help">Seu formulário foi preservado. Copie os dados que quiser manter antes de carregar a outra versão.</p>}
      </div>
      <div className="radio-settings-actions">
        <button className="btn btn-primary" type="submit" disabled={busy || conflict}>{busy ? "Salvando…" : "Salvar configurações"}</button>
        {conflict && <button className="btn btn-secondary" type="button" onClick={reload}>Recarregar configuração</button>}
      </div>
    </form>
    {stored.streamUrl && <RadioPlayer station={stored} preview key={stored.streamUrl} />}
  </>;
}

export function RadioSettingsPage() {
  const { data, error, reload, restricted } = useRadioData<{ settings: RadioSettings }>("/api/radio/configuracao");

  if (restricted) return <AccessDenied />;
  return <div className="radio-area">
    <header className="module-heading radio-heading">
      <h1>Configuração da rádio</h1>
      <Link href="/radio" className="btn btn-secondary"><ArrowLeft size={18} aria-hidden="true" /> Voltar à rádio</Link>
    </header>
    {error ? <LoadError error={error} retry={reload} /> : !data ? <Loading /> :
      <RadioSettingsForm settings={data.settings} reload={reload} />}
  </div>;
}
