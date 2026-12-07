"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Clock3, MapPin, PencilLine, Radio, UserRound } from "lucide-react";
import type { MemberContact, MemberHome, MemberProgramItem } from "@/lib/server/member-types";
import { api, formatDateTime, messageOf, write } from "./client-api";
import { ComunicacaoHome } from "./comunicacao";
import { AccessDenied, useSession } from "./gestao-shell";
import { Empty, LoadError, Loading } from "./painel";

function when(event: MemberProgramItem) {
  return `${formatDateTime(event.start)} até ${formatDateTime(event.end)}`;
}

function ExternalLink({ href, children }: { href: string; children: string }) {
  return <a className="btn btn-secondary" href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
}

function ProgramDetails({ event }: { event: MemberProgramItem }) {
  return <div className="member-event-detail">
    <p><Clock3 aria-hidden="true" size={18} />{when(event)}</p>
    {event.location && <p><MapPin aria-hidden="true" size={18} />{event.location}</p>}
    {event.preacher && <p><UserRound aria-hidden="true" size={18} />{event.preacher}</p>}
    {event.theme && <p><strong>Tema</strong> {event.theme}</p>}
    {event.bibleReferences && <p><strong>Referências bíblicas</strong> {event.bibleReferences}</p>}
    {event.summary && <p className="member-summary">{event.summary}</p>}
    {(event.photoUrl || event.recordingUrl) && <div className="member-actions">
      {event.photoUrl && <ExternalLink href={event.photoUrl}>Ver fotografia autorizada</ExternalLink>}
      {event.recordingUrl && <ExternalLink href={event.recordingUrl}>Assistir à transmissão ou gravação</ExternalLink>}
    </div>}
  </div>;
}

function ContactForm({ contact }: { contact: MemberContact }) {
  const [saved, setSaved] = useState(contact);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setError("");
    setStatus("");
    setBusy(true);
    try {
      const result = await api<MemberContact>("/api/membro/contato", write("PATCH", {
        phone: form.get("phone"), email: form.get("email"),
      }));
      setSaved(result);
      setStatus("Dados de contato atualizados.");
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  }

  return <form className="member-form" onSubmit={submit}>
    <strong>{saved.name}</strong>
    <label>Telefone<input name="phone" type="tel" autoComplete="tel" maxLength={40} defaultValue={saved.phone} /></label>
    <label>E-mail de contato<input name="email" type="email" maxLength={254} autoComplete="email" defaultValue={saved.email}
      aria-describedby="member-email-help" /></label>
    <p id="member-email-help" className="member-help">Esse endereço serve para o contato da igreja. Você continua entrando com o e-mail da sua conta.</p>
    <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar contato"}</button>
    {status && <p role="status">{status}</p>}
    {error && <p className="alert" role="alert">{error}</p>}
  </form>;
}

export function Membro() {
  const user = useSession();
  const allowed = user.grants.includes("member:read");
  const [data, setData] = useState<MemberHome>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!allowed) return;
    const controller = new AbortController();
    api<MemberHome>("/api/membro", { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setData(result); })
      .catch((failure: unknown) => { if (!controller.signal.aborted) setError(messageOf(failure)); });
    return () => controller.abort();
  }, [allowed, attempt]);

  if (!allowed) return <AccessDenied />;
  return <div className="member-area">
    <header className="module-heading member-heading">
      <div><h1>Área do Membro</h1>{data && <p>{data.congregation}</p>}</div>
      {user.grants.includes("member:manage") && <Link href="/membro/cultos" className="btn btn-secondary">
        <PencilLine size={18} aria-hidden="true" />Publicações da programação
      </Link>}
    </header>
    {error ? <LoadError error={error} retry={() => { setError(""); setAttempt(attempt + 1); }} /> : !data ? <Loading /> : <>
      <section className="member-next" aria-labelledby="member-next-title">
        <div className="member-section-heading"><CalendarDays size={19} aria-hidden="true" /><h2 id="member-next-title">Próximo culto</h2></div>
        {data.nextService ? <>
          <h3>{data.nextService.title}</h3>
          <ProgramDetails event={data.nextService} />
        </> : <p>Nenhum culto publicado. A programação estará aqui assim que for divulgada.</p>}
      </section>
      <nav className="member-actions member-quick" aria-label="Acessos da Área do Membro">
        <a className="btn btn-secondary" href="#programacao-membro">Programação<ArrowRight size={16} aria-hidden="true" /></a>
        {user.grants.includes("communications:use") && <a className="btn btn-secondary" href="#mural-avisos">
          Avisos<ArrowRight size={16} aria-hidden="true" />
        </a>}
        {(user.grants.includes("radio:listen") || user.grants.includes("radio:manage")) && <Link className="btn btn-secondary" href="/radio">
          <Radio size={16} aria-hidden="true" />Rádio Web
        </Link>}
        <a className="btn btn-secondary" href="#cultos-anteriores">Cultos anteriores<ArrowRight size={16} aria-hidden="true" /></a>
        <a className="btn btn-secondary" href="#contato-membro">Meu contato<ArrowRight size={16} aria-hidden="true" /></a>
        <Link className="btn btn-secondary" href="/responsavel">Meus vínculos Kids<ArrowRight size={16} aria-hidden="true" /></Link>
      </nav>
      <div className="member-board">
        <section className="member-panel" id="programacao-membro" aria-labelledby="member-program-title">
          <h2 id="member-program-title">Programação da igreja</h2>
          {data.events.length ? <div className="member-event-list">{data.events.map((event) => (
            <details key={event.id}><summary><strong>{event.title}</strong><span>{formatDateTime(event.start)}</span></summary>
              <ProgramDetails event={event} />
            </details>
          ))}</div> : <Empty title="Sem outros eventos publicados" />}
        </section>
        <section className="member-panel" id="contato-membro" aria-labelledby="member-contact-title">
          <h2 id="member-contact-title">Meu contato</h2>
          {data.contact ? <ContactForm contact={data.contact} /> : <p>Procure a secretaria para vincular sua conta ao seu cadastro.</p>}
        </section>
      </div>
      <section className="member-panel" id="cultos-anteriores" aria-labelledby="member-history-title">
        <h2 id="member-history-title">Cultos anteriores</h2>
        {data.history.length ? <div className="member-event-list">{data.history.map((event) => (
          <details key={event.id}><summary><strong>{event.title}</strong><span>{formatDateTime(event.start)}</span></summary>
            <ProgramDetails event={event} />
          </details>
        ))}</div> : <Empty title="Sem cultos anteriores publicados" />}
      </section>
      {user.grants.includes("communications:use") && <ComunicacaoHome />}
    </>}
  </div>;
}
