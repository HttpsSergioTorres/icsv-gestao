"use client";

import { BriefcaseBusiness, Building2, ChartNoAxesColumnIncreasing, HeartHandshake, Search, Users } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  employmentStatuses, opportunityKinds, opportunityStatuses, professionalFields,
  type Company, type ConectaData, type ConectaMetrics, type MyProfessionalProfile,
  type Opportunity, type ProfessionalDetails, type ProfessionalField,
} from "@/lib/server/conecta-types";
import { api, messageOf, write } from "./client-api";
import { PageHeading } from "./painel";
import { useSession } from "./gestao-shell";

type View = "explorar" | "perfil" | "publicacoes" | "indicadores";
type Save = (action: Record<string, unknown>, message: string) => Promise<boolean>;
const endpoint = "/api/conecta";
const fieldKeys = Object.keys(professionalFields) as ProfessionalField[];
const booleanKeys = new Set<ProfessionalField>(["oportunidades", "capacitacao"]);
const longKeys = new Set<ProfessionalField>(["formacao", "certificacoes", "habilidades", "experiencias", "disponibilidade", "servicos"]);

function formText(data: FormData, key: string) {
  return String(data.get(key) ?? "").trim();
}

function Panel({ children }: { children: ReactNode }) {
  return <section className="conecta-panel">{children}</section>;
}

function Details({ details }: { details: ProfessionalDetails }) {
  return <dl className="conecta-details">{fieldKeys.filter((key) => details[key] !== undefined).map((key) => {
    const value = details[key];
    return <div key={key}>
      <dt>{professionalFields[key]}</dt>
      <dd>{key === "situacao" ? employmentStatuses[value as keyof typeof employmentStatuses] :
        key === "curriculo" && typeof value === "string" && value.startsWith("https://")
          ? <a className="text-link" href={value} target="_blank" rel="noopener noreferrer">Abrir currículo</a>
          : typeof value === "boolean" ? value ? "Sim" : "Não" : value}</dd>
    </div>;
  })}</dl>;
}

function ProfileForm({ profile, busy, save }: { profile: MyProfessionalProfile | null; busy: boolean; save: Save }) {
  const [active, setActive] = useState(profile?.active ?? false);
  const [listed, setListed] = useState(profile?.listed ?? false);
  const initial = profile?.details ?? {};

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const details = Object.fromEntries(fieldKeys.map((key) => [key, booleanKeys.has(key) ? data.has(key) : formText(data, key)]));
    await save({
      acao: "perfil", detalhes: details, participa: active, listar: active && listed,
      camposVisiveis: data.getAll("exibir").map(String),
    }, "Perfil profissional salvo.");
  }

  return <Panel>
    <h2>Meu perfil profissional</h2>
    <p>Escolha se deseja participar. Seus dados ficam privados até você habilitar o diretório e marcar os campos que quer compartilhar com a congregação.</p>
    <form className="conecta-form" onSubmit={submit}>
      <fieldset className="conecta-consent">
        <legend>Participação e visibilidade</legend>
        <label className="conecta-check">
          <input type="checkbox" checked={active} onChange={(event) => {
            setActive(event.target.checked);
            if (!event.target.checked) setListed(false);
          }} />Quero participar do Conecta ICSV
        </label>
        <label className="conecta-check">
          <input type="checkbox" checked={listed} disabled={!active} onChange={(event) => setListed(event.target.checked)} />Exibir meu perfil no diretório
        </label>
        <p>Ao desativar a participação, seu perfil, empresas e oportunidades deixam de aparecer. Seus interesses enviados são retirados. Indicadores da igreja usam contagens de participantes.</p>
      </fieldset>
      <div className="conecta-fields">
        {fieldKeys.map((key) => <div className="conecta-field-box" key={key}>
          <label className={booleanKeys.has(key) ? "conecta-check" : "conecta-field"}>
            {booleanKeys.has(key) ? <>
              <input type="checkbox" name={key} defaultChecked={Boolean(initial[key])} />{professionalFields[key]}
            </> : <>
              <span>{professionalFields[key]}</span>
              {key === "situacao" ? <select name={key} defaultValue={String(initial[key] ?? "")}>
                <option value="">Prefiro não informar</option>
                {Object.entries(employmentStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select> : longKeys.has(key) ? <textarea name={key} rows={2} defaultValue={String(initial[key] ?? "")} />
                : <input name={key} type={key === "curriculo" ? "url" : "text"} defaultValue={String(initial[key] ?? "")} />}
            </>}
          </label>
          {listed && <label className="conecta-check conecta-visibility">
            <input name="exibir" value={key} type="checkbox" defaultChecked={profile?.visibleFields.includes(key)} />
            Exibir {professionalFields[key]}
          </label>}
        </div>)}
      </div>
      <button className="btn btn-primary conecta-action" disabled={busy} type="submit">Salvar perfil profissional</button>
    </form>
  </Panel>;
}

function CompanyForm({ company, busy, save, close }: { company?: Company; busy: boolean; save: Save; close: () => void }) {
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (await save({
      acao: "empresa", id: company?.id, nome: formText(data, "nome"),
      segmento: formText(data, "segmento"), servicos: formText(data, "servicos"),
      contato: formText(data, "contato"), ativa: data.has("ativa"),
    }, "Empresa salva.")) close();
  }
  return <form className="conecta-form conecta-edit" onSubmit={submit}>
    <h3>{company ? "Editar empresa" : "Nova empresa"}</h3>
    <div className="conecta-fields">
      <label className="conecta-field">Nome da empresa<input name="nome" maxLength={120} defaultValue={company?.name} required /></label>
      <label className="conecta-field">Segmento<input name="segmento" maxLength={120} defaultValue={company?.sector} required /></label>
      <label className="conecta-field">Produtos e serviços<textarea name="servicos" maxLength={1200} defaultValue={company?.services} required /></label>
      <label className="conecta-field">Contato da empresa<input name="contato" maxLength={200} defaultValue={company?.contact} required /></label>
    </div>
    <label className="conecta-check"><input type="checkbox" name="ativa" defaultChecked={company?.active ?? true} />Exibir empresa para membros da congregação</label>
    <div className="conecta-actions">
      <button type="submit" className="btn btn-primary" disabled={busy}>Salvar empresa</button>
      <button type="button" className="btn btn-secondary" disabled={busy} onClick={close}>Cancelar edição</button>
    </div>
  </form>;
}

function OpportunityForm({ opportunity, companies, busy, save, close }: {
  opportunity?: Opportunity; companies: Company[]; busy: boolean; save: Save; close: () => void;
}) {
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (await save({
      acao: "oportunidade", id: opportunity?.id, empresaId: formText(data, "empresa") || null,
      titulo: formText(data, "titulo"), tipo: formText(data, "tipo"), descricao: formText(data, "descricao"),
      requisitos: formText(data, "requisitos"), status: formText(data, "status"),
    }, "Oportunidade salva.")) close();
  }
  return <form className="conecta-form conecta-edit" onSubmit={submit}>
    <h3>{opportunity ? "Editar oportunidade" : "Nova oportunidade"}</h3>
    <p>Oportunidades abertas aparecem para os membros da congregação. Ao preencher a oportunidade, atualize a situação para registrar o resultado.</p>
    <div className="conecta-fields">
      <label className="conecta-field">Título da oportunidade<input name="titulo" maxLength={120} defaultValue={opportunity?.title} required /></label>
      <label className="conecta-field">Tipo de oportunidade<select name="tipo" defaultValue={opportunity?.kind ?? "emprego"}>
        {Object.entries(opportunityKinds).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select></label>
      <label className="conecta-field">Descrição da oportunidade<textarea name="descricao" maxLength={1800} defaultValue={opportunity?.description} required /></label>
      <label className="conecta-field">Requisitos<textarea name="requisitos" maxLength={1400} defaultValue={opportunity?.requirements} /></label>
      <label className="conecta-field">Empresa vinculada<select name="empresa" defaultValue={opportunity?.companyId ?? ""}>
        <option value="">Nenhuma empresa</option>
        {companies.filter(({ id, active }) => active || id === opportunity?.companyId).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label className="conecta-field">Situação da oportunidade<select name="status" defaultValue={opportunity?.status ?? "aberta"}>
        {Object.entries(opportunityStatuses).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select></label>
    </div>
    <div className="conecta-actions">
      <button type="submit" className="btn btn-primary" disabled={busy}>Salvar oportunidade</button>
      <button type="button" className="btn btn-secondary" disabled={busy} onClick={close}>Cancelar edição</button>
    </div>
  </form>;
}

function Publications({ data, busy, save }: { data: ConectaData; busy: boolean; save: Save }) {
  const [company, setCompany] = useState<Company | "new" | null>(null);
  const [opportunity, setOpportunity] = useState<Opportunity | "new" | null>(null);
  const active = data.profile?.active;
  return <div className="conecta-stack">
    {!active && <p className="conecta-info">Ative a participação em Meu perfil profissional para criar ou editar publicações.</p>}
    <Panel>
      <div className="conecta-section-heading"><h2>Minhas empresas</h2>
        {active && !company && <button className="btn btn-primary" type="button" onClick={() => setCompany("new")}>Nova empresa</button>}
      </div>
      {company && active && <CompanyForm key={company === "new" ? company : company.id} company={company === "new" ? undefined : company}
        busy={busy} save={save} close={() => setCompany(null)} />}
      {data.myCompanies.length === 0 && !company && <p>Nenhuma empresa cadastrada.</p>}
      {data.myCompanies.map((item) => <article className="conecta-list-row" key={item.id}>
        <div><h3>{item.name}</h3><p>{item.active && active ? item.sector : "Oculta no diretório"}</p></div>
        {active && <button type="button" className="btn btn-secondary" onClick={() => setCompany(item)}>Editar empresa</button>}
      </article>)}
    </Panel>
    <Panel>
      <div className="conecta-section-heading"><h2>Minhas oportunidades</h2>
        {active && !opportunity && <button className="btn btn-primary" type="button" onClick={() => setOpportunity("new")}>Nova oportunidade</button>}
      </div>
      {opportunity && active && <OpportunityForm key={opportunity === "new" ? opportunity : opportunity.id}
        opportunity={opportunity === "new" ? undefined : opportunity}
        companies={data.myCompanies} busy={busy} save={save} close={() => setOpportunity(null)} />}
      {data.myOpportunities.length === 0 && !opportunity && <p>Nenhuma oportunidade publicada.</p>}
      {data.myOpportunities.map((item) => <article className="conecta-owned-opportunity" key={item.id}>
        <div className="conecta-list-row">
          <div><h3>{item.title}</h3><p>{opportunityKinds[item.kind]} · {opportunityStatuses[item.status]}</p></div>
          {active && <button type="button" className="btn btn-secondary" onClick={() => setOpportunity(item)}>Editar oportunidade</button>}
        </div>
        <details>
          <summary>Interesses recebidos ({item.interests.length})</summary>
          {item.interests.length ? <ul className="conecta-interest-list">{item.interests.map(({ id, contact, note }) =>
            <li key={id}><strong>{contact || "Contato não informado"}</strong>{note && <p>{note}</p>}</li>,
          )}</ul> : <p>Nenhum interesse registrado.</p>}
        </details>
      </article>)}
    </Panel>
  </div>;
}

function normalized(value: string) {
  return value.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function Explore({ data, busy, save }: { data: ConectaData; busy: boolean; save: Save }) {
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [interest, setInterest] = useState<string | null>(null);
  const query = normalized(search.trim());
  const matches = (values: unknown[]) => normalized(values.filter((value) => typeof value === "string").join(" ")).includes(query);
  const opportunities = data.opportunities.filter((item) => (!kind || kind === item.kind)
    && matches([item.title, item.description, item.requirements, item.company]));
  const professionals = data.professionals.filter(({ details }) => matches(Object.values(details)));
  const companies = data.companies.filter((item) => matches([item.name, item.sector, item.services]));

  async function submitInterest(event: FormEvent<HTMLFormElement>, opportunityId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (await save({
      acao: "interesse", oportunidadeId: opportunityId, contato: formText(form, "contato"), mensagem: formText(form, "mensagem"),
    }, "Interesse registrado.")) setInterest(null);
  }

  return <div className="conecta-stack">
    <Panel>
      <div className="conecta-fields">
        <label className="conecta-field"><span className="conecta-icon-label"><Search size={16} aria-hidden="true" />Buscar no Conecta</span>
          <input type="search" value={search} placeholder="Ex.: Administração, planilhas" onChange={(event) => setSearch(event.target.value)} />
        </label>
        <label className="conecta-field">Filtrar oportunidades por tipo<select value={kind} onChange={(event) => setKind(event.target.value)}>
          <option value="">Todos os tipos</option>
          {Object.entries(opportunityKinds).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select></label>
      </div>
    </Panel>
    <section className="conecta-stack" aria-labelledby="conecta-opportunities">
      <h2 id="conecta-opportunities"><BriefcaseBusiness aria-hidden="true" size={22} />Oportunidades</h2>
      {!opportunities.length && <Panel><p>Nenhuma oportunidade para a busca atual.</p></Panel>}
      <div className="conecta-cards">
        {opportunities.map((item) => <article className="conecta-panel conecta-card" key={item.id}>
          <span className="conecta-type">{opportunityKinds[item.kind]}</span>
          <h3>{item.title}</h3>{item.company && <p className="conecta-company-name">{item.company}</p>}
          <p>{item.description}</p>
          {item.requirements && <div><strong>Requisitos</strong><p>{item.requirements}</p></div>}
          {data.profile?.active && !data.myOpportunities.some(({ id }) => id === item.id) &&
            (data.interested.includes(item.id) ? <button type="button" className="btn btn-secondary" disabled={busy}
              onClick={() => void save({ acao: "retirar-interesse", oportunidadeId: item.id }, "Interesse retirado.")}>Retirar interesse</button>
              : <button type="button" className="btn btn-secondary" onClick={() => setInterest(interest === item.id ? null : item.id)}>
                <HeartHandshake size={16} aria-hidden="true" />Tenho interesse
              </button>)}
          {interest === item.id && <form className="conecta-form" onSubmit={(event) => void submitInterest(event, item.id)}>
            <p>Seu contato e sua mensagem serão compartilhados apenas com quem publicou a oportunidade.</p>
            <label className="conecta-field">Contato para retorno<input name="contato" maxLength={200} required /></label>
            <label className="conecta-field">Mensagem opcional<textarea name="mensagem" maxLength={1000} rows={2} /></label>
            <button type="submit" className="btn btn-primary" disabled={busy}>Enviar interesse</button>
          </form>}
        </article>)}
      </div>
    </section>
    <section className="conecta-stack" aria-labelledby="conecta-directory">
      <h2 id="conecta-directory"><Users aria-hidden="true" size={22} />Diretório profissional</h2>
      {!professionals.length && <Panel><p>Nenhum perfil disponível para a busca atual.</p></Panel>}
      <div className="conecta-cards">
        {professionals.map(({ id, details }) => <article className="conecta-panel conecta-card" key={id}>
          <h3>{details.nome || details.profissao || "Perfil profissional"}</h3>
          <Details details={details} />
        </article>)}
      </div>
    </section>
    <section className="conecta-stack" aria-labelledby="conecta-companies">
      <h2 id="conecta-companies"><Building2 aria-hidden="true" size={22} />Empresas e empreendimentos</h2>
      {!companies.length && <Panel><p>Nenhuma empresa disponível para a busca atual.</p></Panel>}
      <div className="conecta-cards">
        {companies.map(({ id, name, sector, services, contact }) => <article className="conecta-panel conecta-card" key={id}>
          <h3>{name}</h3><p className="conecta-company-name">{sector}</p><p>{services}</p>
          <div><strong>Contato profissional</strong><p>{contact}</p></div>
        </article>)}
      </div>
    </section>
  </div>;
}

function Metrics({ data }: { data: ConectaMetrics }) {
  const totals = [
    ["Profissionais participantes", data.profissionais],
    ["Em busca de emprego ou novas oportunidades", data.emBusca],
    ["Interessados em capacitação", data.interessadosCapacitacao],
    ["Empresas no diretório", data.empresas],
    ["Oportunidades abertas", data.vagasDisponiveis],
    ["Oportunidades preenchidas", data.oportunidadesPreenchidas],
  ] as const;
  return <Panel>
    <h2><ChartNoAxesColumnIncreasing size={22} aria-hidden="true" />Indicadores da congregação</h2>
    <dl className="conecta-metrics">{totals.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <div className="conecta-fields">
      {([["Áreas de atuação", data.areas], ["Habilidades cadastradas", data.qualificacoes]] as const).map(([label, items]) =>
        <section key={label}><h3>{label}</h3>
          {items.length ? <ul className="conecta-counts">{items.map(({ nome, quantidade }) => <li key={nome}><span>{nome}</span><strong>{quantidade}</strong></li>)}</ul>
            : <p>Nenhum dado registrado.</p>}
        </section>,
      )}
    </div>
  </Panel>;
}

export function Conecta() {
  const user = useSession();
  const [view, setView] = useState<View>(user.grants.includes("conecta:use") ? "explorar" : "indicadores");
  const [data, setData] = useState<ConectaData | null>(null);
  const [version, setVersion] = useState(0);
  const [loadedVersion, setLoadedVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    api<ConectaData>(endpoint, { signal: abort.signal }).then((value) => {
      setData(value);
      setLoadedVersion(version);
      setLoading(false);
    }).catch((failure: unknown) => {
      if (!abort.signal.aborted) {
        setError(messageOf(failure));
        setLoading(false);
      }
    });
    return () => abort.abort();
  }, [user.id, user.profileId, user.congregacaoId, version]);

  async function save(action: Record<string, unknown>, message: string) {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api(endpoint, write("POST", action));
      setVersion((value) => value + 1);
      setSuccess(message);
      return true;
    } catch (failure) {
      setError(messageOf(failure));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const tabs = [
    ...(data?.canUse ? [
      { key: "explorar", title: "Explorar" }, { key: "perfil", title: "Meu perfil profissional" },
      { key: "publicacoes", title: "Minhas publicações" },
    ] : []),
    ...(data?.metrics ? [{ key: "indicadores", title: "Indicadores" }] : []),
  ];

  return <>
    <PageHeading title="Conecta ICSV" description="Encontre oportunidades, conheça profissionais e compartilhe serviços com sua congregação." />
    <div className="conecta-stack">
      {tabs.length > 0 && <nav aria-label="Áreas do Conecta" className="conecta-nav">
        {tabs.map(({ key, title }) => <button className="btn btn-secondary" type="button" aria-pressed={view === key}
          key={key} onClick={() => { setView(key as View); setError(""); setSuccess(""); }}>{title}</button>)}
      </nav>}
      {loading && <p role="status">Carregando Conecta ICSV…</p>}
      {error && <div className="alert" role="alert">{error}
        {!data && <button type="button" className="btn btn-secondary" onClick={() => {
          setError(""); setLoading(true); setVersion((value) => value + 1);
        }}>Tentar novamente</button>}
      </div>}
      {success && <p className="success-banner" role="status">{success}</p>}
      {data?.canUse && view === "explorar" && <Explore busy={busy} data={data} save={save} />}
      {data?.canUse && view === "perfil" && <ProfileForm key={loadedVersion} profile={data.profile} busy={busy} save={save} />}
      {data?.canUse && view === "publicacoes" && <Publications data={data} busy={busy} save={save} />}
      {data?.metrics && view === "indicadores" && <Metrics data={data.metrics} />}
    </div>
  </>;
}
