export async function seedConecta(client, { congregationId, ordinaryUserId, volunteerUserId, id }) {
  const profiles = [
    [ordinaryUserId, {
      nome: "Eliane de Teste", profissao: "Assistente administrativa", area: "Administração",
      habilidades: "Planilhas, Organização de documentos", situacao: "desempregado", oportunidades: true, capacitacao: true,
    }, ["nome", "profissao", "area", "habilidades"]],
    [volunteerUserId, {
      nome: "Rafaela de Teste", profissao: "Prestadora de serviços", area: "Serviços",
      habilidades: "Atendimento, Comunicação", situacao: "autonomo", servicos: "Apoio a eventos",
    }, ["nome", "profissao", "area", "servicos"]],
  ];
  for (const [userId, details, visibility] of profiles) {
    await client.query(`
      INSERT INTO icsv_conecta_profiles (user_id, congregation_id, details, visible_fields, active, listed, opted_in_at)
      VALUES ($1, $2, $3, $4, true, true, now())
      ON CONFLICT (user_id, congregation_id) DO NOTHING
    `, [userId, congregationId, details, visibility]);
  }

  await client.query(`
    INSERT INTO icsv_conecta_companies (id, owner_id, congregation_id, name, sector, services, contact)
    VALUES ($1, $2, $3, 'Ateliê Horizonte (fictício)', 'Eventos', 'Apoio a pequenos eventos.', 'atelie@icsv.example')
    ON CONFLICT DO NOTHING
  `, [id(1810), volunteerUserId, congregationId]);
  await client.query(`
    INSERT INTO icsv_conecta_opportunities (id, owner_id, congregation_id, company_id, title, kind, description, requirements, status)
    VALUES ($1, $2, $3, $4, 'Auxiliar de eventos (fictício)', 'emprego',
      'Apoiar a equipe na organização do espaço e no acolhimento.', 'Organização e disponibilidade aos sábados.', 'aberta'),
      ($5, $2, $3, $4, 'Introdução a planilhas (fictício)', 'capacitacao',
      'Encontro prático para trabalhar com tabelas.', 'Conhecimentos básicos de informática.', 'aberta')
    ON CONFLICT DO NOTHING
  `, [id(1811), volunteerUserId, congregationId, id(1810), id(1812)]);
}
