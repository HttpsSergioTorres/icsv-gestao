"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays } from "lucide-react";
import type { MemberEdition } from "@/lib/server/member-types";
import { api, formatDateTime, messageOf, write } from "./client-api";
import { AccessDenied, useSession } from "./gestao-shell";
import { Modal } from "./modal";
import { Empty, LoadError, Loading } from "./painel";

type Editions = { items: MemberEdition[]; from: string; to: string };

function Editor({ item, close, saved }: { item: MemberEdition; close: () => void; saved: (published: boolean) => void }) {
  const { editorial } = item;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const published = submitter?.getAttribute("value") === "publish";
    const form = new FormData(event.currentTarget);
    setError("");
    setBusy(true);
    try {
      await api("/api/membro/cultos", write("POST", {
        eventId: item.eventId, start: item.start, revision: editorial.revision, published,
        title: form.get("title"), theme: form.get("theme"), preacher: form.get("preacher"),
        location: form.get("location"), bibleReferences: form.get("bibleReferences"), summary: form.get("summary"),
        photoUrl: form.get("photoUrl"), photoAuthorized: form.get("photoAuthorized") === "on",
        recordingUrl: form.get("recordingUrl"),
      }));
      saved(published);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  }

  return <Modal title="Editar publicação" close={() => { if (!busy) close(); }}>
    <form className="member-form" onSubmit={submit}>
      <p><strong>{formatDateTime(item.start)}</strong></p>
      <label>Título<input name="title" defaultValue={editorial.title} required maxLength={160} /></label>
      <label>Local<input name="location" defaultValue={editorial.location} maxLength={160} /></label>
      <label>Tema<input name="theme" defaultValue={editorial.theme} maxLength={160} /></label>
      <label>Pregador ou responsável<input name="preacher" defaultValue={editorial.preacher} maxLength={160} /></label>
      <label>Referências bíblicas<input name="bibleReferences" defaultValue={editorial.bibleReferences} maxLength={400} /></label>
      <label>Resumo da mensagem<textarea name="summary" defaultValue={editorial.summary} rows={4} maxLength={4000} /></label>
      <label>Endereço da fotografia<input name="photoUrl" type="url" defaultValue={editorial.photoUrl} maxLength={1000} /></label>
      <label className="member-check"><input name="photoAuthorized" type="checkbox" defaultChecked={editorial.photoAuthorized} />Autorização de uso da fotografia</label>
      <p className="member-help">A foto aparece para os membros somente com a autorização marcada.</p>
      <label>Link da transmissão ou gravação<input name="recordingUrl" type="url" defaultValue={editorial.recordingUrl} maxLength={1000} /></label>
      {editorial.published && <p className="member-help">Salvar como rascunho retira a publicação da Área do Membro.</p>}
      {error && <p className="alert" role="alert">{error}</p>}
      <footer className="modal-actions">
        <button type="submit" className="btn btn-secondary" value="draft" disabled={busy}>Salvar como rascunho</button>
        <button type="submit" className="btn btn-primary" value="publish" disabled={busy}>Publicar para membros</button>
      </footer>
    </form>
  </Modal>;
}

export function MembroCultos() {
  const user = useSession();
  const allowed = user.grants.includes("member:manage");
  const [data, setData] = useState<Editions>();
  const [period, setPeriod] = useState<{ from?: string; to?: string }>({});
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [current, setCurrent] = useState<MemberEdition>();
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!allowed) return;
    const controller = new AbortController();
    const filters = new URLSearchParams();
    if (period.from) filters.set("from", period.from);
    if (period.to) filters.set("to", period.to);
    api<Editions>(`/api/membro/cultos?${filters}`, { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setData(result); })
      .catch((failure: unknown) => { if (!controller.signal.aborted) setError(messageOf(failure)); });
    return () => controller.abort();
  }, [allowed, period, attempt]);

  if (!allowed) return <AccessDenied />;
  return <div className="member-area">
    <header className="module-heading member-heading">
      <div><h1>Publicações da programação</h1><p>Escolha uma atividade e revise os detalhes antes de publicar.</p></div>
      {user.grants.includes("member:read") && <Link href="/membro" className="btn btn-secondary">
        <ArrowLeft size={18} aria-hidden="true" />Área do Membro
      </Link>}
    </header>
    {notice && <p className="success-banner" role="status">{notice}</p>}
    <section className="member-panel" aria-labelledby="member-editions-title">
      <h2 id="member-editions-title">Atividades disponíveis</h2>
      <form className="member-filter" key={data ? `${data.from}:${data.to}` : "initial"} onSubmit={(event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        setError("");
        setData(undefined);
        setPeriod({ from: String(fields.get("from") || ""), to: String(fields.get("to") || "") });
      }}>
        <label>De<input type="date" name="from" defaultValue={data?.from ?? period.from} /></label>
        <label>Até<input type="date" name="to" defaultValue={data?.to ?? period.to} /></label>
        <button className="btn btn-secondary" type="submit">Filtrar atividades</button>
      </form>
      {error ? <LoadError error={error} retry={() => { setError(""); setAttempt(attempt + 1); }} /> : !data ? <Loading />
        : data.items.length ? <ul className="member-event-list">{data.items.map((item) => (
          <li key={`${item.eventId}:${item.start}`}>
            <button className="member-edit-link" onClick={() => { setNotice(""); setCurrent(item); }}>
              <CalendarDays aria-hidden="true" size={19} />
              <span><strong>{item.editorial.title}</strong><small>{formatDateTime(item.start)}</small></span>
              <span className="member-state">{item.editorial.published ? "Publicado" : item.editorial.revision ? "Rascunho" : "A publicar"}</span>
            </button>
          </li>
        ))}</ul> : <Empty title="Nenhuma atividade neste período" />}
    </section>
    {current && <Editor item={current} close={() => setCurrent(undefined)} saved={(published) => {
      setCurrent(undefined);
      setNotice(published ? "Publicação disponível para os membros." : "Rascunho salvo.");
      setAttempt((value) => value + 1);
    }} />}
  </div>;
}
