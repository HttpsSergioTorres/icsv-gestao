export async function seedMember(client, { id, congregationId, adminId }) {
  const format = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const seeds = [
    {
      id: id(1710), titulo: 'Culto da família', inicio: `${format(1)}T18:00:00-03:00`, fim: `${format(1)}T19:30:00-03:00`,
      tipo: 'culto', status: 'agendado', tema: 'Unidos em oração', pregador: 'Liderança fictícia',
      referencias: 'Atos 2:42', resumo: 'Encontro de oração e comunhão para toda a família.',
    },
    {
      id: id(1711), titulo: 'Culto de gratidão', inicio: `${format(-7)}T18:00:00-03:00`, fim: `${format(-7)}T19:30:00-03:00`,
      tipo: 'culto', status: 'realizado', tema: 'Gratidão em todo tempo', pregador: 'Liderança fictícia',
      referencias: '1 Tessalonicenses 5:18', resumo: 'A mensagem refletiu sobre agradecer a Deus em todos os momentos.',
    },
    {
      id: id(1712), titulo: 'Encontro de boas-vindas', inicio: `${format(3)}T17:30:00-03:00`, fim: `${format(3)}T19:00:00-03:00`,
      tipo: 'evento', status: 'agendado', tema: 'Conheça a igreja', pregador: '',
      referencias: '', resumo: 'Recepção e apresentação das atividades abertas à comunidade.',
    },
  ];

  for (const seed of seeds) {
    const { id, titulo, inicio, fim, tipo, status } = seed;
    const local = 'Sede ICSV San Vale';
    await client.query(`
      INSERT INTO icsv_records (id, resource, congregation_id, data)
      VALUES ($1, 'eventos', $2, $3) ON CONFLICT (id) DO NOTHING
    `, [id, congregationId, { titulo, inicio, fim, tipo, status, local, congregacaoId: congregationId }]);
    await client.query(`
      INSERT INTO icsv_record_links (source_id, field, target_id, target_resource)
      VALUES ($1, 'congregacaoId', $2, 'congregacoes') ON CONFLICT DO NOTHING
    `, [id, congregationId]);
    await client.query(`
      INSERT INTO icsv_member_publications (event_id, starts_at, congregation_id, title, location,
        theme, preacher, bible_references, summary, published, updated_by)
      SELECT e.id, (e.data->>'inicio')::timestamptz, $2, $3, $4, $5, $6, $7, $8, true, $9
      FROM icsv_records e WHERE e.id = $1 AND e.congregation_id = $2 AND e.resource = 'eventos'
        AND e.data->>'inicio' = $10
      ON CONFLICT DO NOTHING
    `, [id, congregationId, titulo, local, seed.tema, seed.pregador, seed.referencias, seed.resumo, adminId, inicio]);
  }
}
