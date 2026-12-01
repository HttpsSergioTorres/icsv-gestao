"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, CalendarDays, Users } from "lucide-react";
import type { KidsTurma, KidsTurmasData } from "@/lib/server/kids-turmas";
import { api, formatDateTime, messageOf, write } from "./client-api";
import "./kids.css";

type Save = (input: Record<string, unknown>, message: string) => void;

function textField(form: FormData, key: string) {
  return String(form.get(key) ?? "");
}

export function TurmasKids({ home }: { home: string }) {
  const [data, setData] = useState<KidsTurmasData>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState(0);
  const isHome = home === "/kids/turmas";

  useEffect(() => {
    const controller = new AbortController();
    api<KidsTurmasData>("/api/kids/turmas", { signal: controller.signal })
      .then((response) => { if (!controller.signal.aborted) setData(response); })
      .catch((failure: unknown) => { if (!controller.signal.aborted) setError(messageOf(failure)); });
    return () => controller.abort();
  }, [attempt]);

  async function save(input: Record<string, unknown>, message: string) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await api("/api/kids/turmas", write("POST", input));
      setData(await api<KidsTurmasData>("/api/kids/turmas"));
      setNotice(message);
    } catch (failure) {
      setError(messageOf(failure, "Não foi possível atualizar a turma."));
    } finally {
      setBusy(false);
    }
  }

  return <div className="kids-admin">
    <header className="module-heading">
      <div><h1>Turmas Kids</h1><p>Organize a programação e acompanhe a participação de cada turma.</p></div>
      <Link className="btn btn-secondary" href={isHome ? "/selecionar-perfil" : home}>
        <ArrowLeft size={16} aria-hidden="true" />{isHome ? "Central de módulos" : "Voltar ao início"}
      </Link>
    </header>
    <div aria-live="polite">
      {notice && <p className="kids-success" role="status">{notice}</p>}
      {error && <p className="kids-alert" role="alert">{error}</p>}
    </div>
    {!data && error && <button className="btn btn-secondary" type="button" onClick={() => { setError(""); setAttempt((value) => value + 1); }}>Tentar novamente</button>}
    {!data && !error && <p role="status">Carregando turmas…</p>}
    {data?.gerencia && <section className="kids-paper kids-admin-section">
      <h2>Criar turma</h2>
      <form className="kids-form" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void save({ acao: "criarTurma", nome: textField(form, "nome"), descricao: textField(form, "descricao") }, "Turma criada.");
      }}>
        <label>Nome da turma<input name="nome" required maxLength={100} /></label>
        <label>Descrição <input name="descricao" maxLength={500} /></label>
        <button className="btn btn-primary" type="submit" disabled={busy}>Criar turma</button>
      </form>
    </section>}
    {data && !data.turmas.length && <div className="kids-paper">
      <p className="kids-muted">{data.gerencia ? "Ainda não há turmas nesta congregação." : "A administração ainda não atribuiu uma turma ao seu perfil."}</p>
    </div>}
    {data?.turmas.map((turma) => <TurmaCard key={turma.id} turma={turma} data={data} busy={busy} save={(...args) => void save(...args)} />)}
  </div>;
}

function TurmaCard({ turma, data, busy, save }: { turma: KidsTurma; data: KidsTurmasData; busy: boolean; save: Save }) {
  const [crianca, setCrianca] = useState("");
  const [professor, setProfessor] = useState("");
  const availableChildren = data.criancas.filter(({ id }) => !turma.criancas.some((child) => child.id === id));
  const availableStaff = data.professores.filter(({ id }) => !turma.professores.some((staff) => staff.id === id));

  function program(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const inicio = textField(form, "inicio");
    save({
      acao: "programar", turmaId: turma.id, titulo: textField(form, "titulo"),
      inicio: `${inicio}:00-03:00`, descricao: textField(form, "descricao"),
    }, "Atividade programada.");
  }

  return <section className="kids-paper kids-admin-section" aria-labelledby={`class-${turma.id}`}>
    <h2 id={`class-${turma.id}`}>{turma.nome}</h2>
    {turma.descricao && <p>{turma.descricao}</p>}
    <div className="kids-turma-grid">
      <div className="kids-turma-group">
        <h3><Users size={18} aria-hidden="true" />Crianças matriculadas</h3>
        {turma.criancas.length ? <ul className="kids-turma-list">{turma.criancas.map(({ id, nome }) => <li key={id}>
          <span>{nome}</span>
          {data.gerencia && <button type="button" disabled={busy} className="btn btn-secondary"
            aria-label={`Remover matrícula de ${nome}`}
            onClick={() => save({ acao: "matricularCrianca", turmaId: turma.id, criancaId: id, ativo: false }, "Matrícula encerrada.")}>Remover</button>}
        </li>)}</ul> : <p className="kids-muted">Nenhuma matrícula ativa.</p>}
        {data.gerencia && <form className="kids-form" onSubmit={(event) => {
          event.preventDefault();
          save({ acao: "matricularCrianca", turmaId: turma.id, criancaId: crianca, ativo: true }, "Criança matriculada.");
          setCrianca("");
        }}>
          <label>Criança para matrícula<select required value={crianca} onChange={(event) => setCrianca(event.target.value)}>
            <option value="">Selecione</option>{availableChildren.map(({ id, nome }) => <option key={id} value={id}>{nome}</option>)}
          </select></label>
          <button className="btn btn-secondary" type="submit" disabled={busy || !availableChildren.length}>Matricular</button>
        </form>}
      </div>
      {data.gerencia && <div className="kids-turma-group">
        <h3>Professores autorizados</h3>
        {turma.professores.length ? <ul className="kids-turma-list">{turma.professores.map(({ id, nome }) => <li key={id}>
          <span>{nome}</span><button type="button" disabled={busy} className="btn btn-secondary"
            aria-label={`Remover professor ${nome}`}
            onClick={() => save({ acao: "atribuirProfessor", turmaId: turma.id, usuarioId: id, ativo: false }, "Acesso do professor removido.")}>Remover</button>
        </li>)}</ul> : <p className="kids-muted">Nenhum professor atribuído.</p>}
        <form className="kids-form" onSubmit={(event) => {
          event.preventDefault();
          save({ acao: "atribuirProfessor", turmaId: turma.id, usuarioId: professor, ativo: true }, "Professor autorizado nesta turma.");
          setProfessor("");
        }}>
          <label>Professor para atribuição<select required value={professor} onChange={(event) => setProfessor(event.target.value)}>
            <option value="">Selecione</option>{availableStaff.map(({ id, nome }) => <option key={id} value={id}>{nome}</option>)}
          </select></label>
          <button className="btn btn-secondary" type="submit" disabled={busy || !availableStaff.length}>Atribuir professor</button>
        </form>
      </div>}
    </div>
    <div className="kids-turma-group">
      <h3><CalendarDays size={18} aria-hidden="true" />Programação</h3>
      {turma.atividades.length === 0 && <p className="kids-muted">Nenhuma atividade cadastrada.</p>}
      <ul className="kids-turma-activities">{turma.atividades.map((activity) => {
        const started = Date.parse(activity.inicio) <= Date.now();
        const participants = turma.criancas.filter(({ matriculadaEm }) => matriculadaEm <= activity.inicio);
        return <li key={activity.id} className="kids-link-item">
          <h4>{activity.titulo}</h4>
          <p className="kids-muted"><time dateTime={activity.inicio}>{formatDateTime(activity.inicio)}</time></p>
          {activity.descricao && <p>{activity.descricao}</p>}
          {started && participants.map(({ id, nome }) => {
            const presenca = activity.presencas.find(({ criancaId }) => criancaId === id)?.presenca;
            return <div className="kids-attendance" key={id}>
              <span>{nome} · {presenca === "presente" ? "Presente" : presenca === "ausente" ? "Ausente" : "Presença não registrada"}</span>
              <div className="kids-actions">
                {(["presente", "ausente"] as const).map((state) => <button type="button" key={state}
                  aria-label={`Marcar ${state === "presente" ? "presença" : "ausência"} de ${nome}`}
                  aria-pressed={presenca === state} className={presenca === state ? "btn btn-primary" : "btn btn-secondary"}
                  disabled={busy}
                  onClick={() => save({ acao: "registrarPresenca", atividadeId: activity.id, criancaId: id, presenca: state }, "Participação registrada.")}>
                  {state === "presente" ? "Presente" : "Ausente"}
                </button>)}
              </div>
            </div>;
          })}
        </li>;
      })}</ul>
      <form className="kids-form" onSubmit={program}>
        <label>Título da atividade<input name="titulo" required maxLength={120} /></label>
        <label>Início da atividade (horário de Brasília)<input name="inicio" type="datetime-local" required /></label>
        <label>Descrição da atividade<input name="descricao" maxLength={500} /></label>
        <button className="btn btn-primary" type="submit" disabled={busy}>Programar atividade</button>
      </form>
    </div>
  </section>;
}
