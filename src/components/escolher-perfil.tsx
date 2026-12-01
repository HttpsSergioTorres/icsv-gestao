"use client";

import { ArrowRight, Building2, LockKeyhole } from "lucide-react";
import { useEffect, useState } from "react";
import { api, ApiError, messageOf, write } from "./client-api";
import { Marca } from "./marca";
import "./central-modulos.css";

type Module = { id: string; title: string };
type Profile = { id: string; nome: string; congregacao: string; selected: boolean; kids: boolean; modules: Module[] };

export function EscolherPerfil() {
  const [profiles, setProfiles] = useState<Profile[]>();
  const [kidsLocked, setKidsLocked] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api<{ profiles: Profile[]; kidsLocked: boolean }>("/api/auth/profile", { signal: controller.signal })
      .then(({ profiles, kidsLocked }) => {
        if (!controller.signal.aborted) { setProfiles(profiles); setKidsLocked(kidsLocked); }
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        if (failure instanceof ApiError && failure.status === 401) window.location.replace("/login");
        else setError(messageOf(failure));
      });
    return () => controller.abort();
  }, [attempt]);

  async function choose(profile: Profile, moduleId?: string) {
    if (busy) return;
    setError("");
    if (kidsLocked && !profile.kids && !password) {
      setError("Informe a senha do responsável para abrir um perfil adulto.");
      document.getElementById("kids-unlock")?.focus();
      return;
    }
    setBusy(true);
    try {
      const { destination } = await api<{ destination: string }>("/api/auth/profile", write("POST", {
        assignmentId: profile.id, moduleId, ...(kidsLocked && !profile.kids ? { password } : {}),
      }));
      setPassword("");
      if ("BroadcastChannel" in window) {
        const channel = new BroadcastChannel("icsv-session");
        channel.postMessage("profile-changed");
        channel.close();
      }
      window.location.replace(destination);
    } catch (failure) {
      setError(messageOf(failure));
      setBusy(false);
      setPassword("");
      setAttempt((current) => current + 1);
    }
  }

  async function signOut() {
    try {
      setBusy(true);
      await api("/api/auth/logout", { method: "POST" });
      window.location.replace("/login");
    } catch (failure) {
      setError(messageOf(failure));
      setBusy(false);
    }
  }

  return <main className="central-shell">
    <header className="central-top"><Marca /><button className="btn btn-secondary" type="button" disabled={busy} onClick={signOut}>Sair</button></header>
    <section className="central-content" aria-labelledby="profile-title">
      <h1 id="profile-title">Central de módulos</h1>
      <p>Escolha o módulo ou a página inicial de um dos seus perfis.</p>
      {!profiles && !error && <p role="status">Carregando perfis…</p>}
      {profiles?.length === 0 && <p role="status">Sua conta ainda não tem um acesso disponível. Procure a administração da ICSV San Vale.</p>}
      {kidsLocked && <div className="central-unlock">
        <label htmlFor="kids-unlock"><LockKeyhole size={20} aria-hidden="true" />Senha do responsável</label>
        <input id="kids-unlock" type="password" autoComplete="current-password" maxLength={128} value={password}
          aria-describedby="kids-unlock-help" onChange={(event) => setPassword(event.target.value)} />
        <p id="kids-unlock-help">A senha é exigida para abrir um perfil adulto.</p>
      </div>}
      {error && <p role="alert" className="alert">{error}</p>}
      {error && !profiles && <button className="btn btn-secondary" type="button" onClick={() => { setError(""); setAttempt(attempt + 1); }}>Tentar novamente</button>}
      <div className="central-grid">
        {profiles?.map((profile) => <section className="central-profile" key={profile.id} aria-label={profile.nome}>
          <button className="central-primary" disabled={busy} type="button" onClick={() => choose(profile)}>
            <Building2 size={22} aria-hidden="true" />
            <span><strong>{profile.nome}</strong><small>{profile.congregacao}{profile.selected ? " · Em uso" : ""}</small></span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
          {profile.modules.length > 1 && <ul className="central-modules">
            {profile.modules.map((module) => <li key={module.id}><button className="btn btn-secondary"
              type="button" disabled={busy} onClick={() => choose(profile, module.id)}>{module.title}</button></li>)}
          </ul>}
        </section>)}
      </div>
    </section>
  </main>;
}
