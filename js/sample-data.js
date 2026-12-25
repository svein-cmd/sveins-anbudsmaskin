// Made-up tenders for phase 1. Buyers and tenders do not exist.
// Deadlines are given as days from today, so the demo always looks current.

const SAMPLE_PROFILE = {
  included: ['Microsoft 365', 'skytjenester', 'IT-drift', 'systemutvikling', 'integrasjon', 'IT-konsulent', 'cloud services', 'managed services'],
  excluded: ['bygg og anlegg', 'renhold', 'medisinsk utstyr'],
  cpv: ['72000000 IT-tjenester', '72222300 Informasjonsteknologi', '72260000 Programvaretjenester', '48000000 Programvare og systemer'],
};

const SAMPLE_TENDERS = (() => {
  // status, title, buyer, place, value in NOK (null = unknown), days to deadline, score, source, matches, extra
  const rows = [
    ['new', 'Rammeavtale for drift av Microsoft 365', 'Fjordvik kommune', 'Vestland', 12000000, 24, 94, 'Doffin + TED', ['Microsoft 365', 'IT-drift']],
    ['new', 'Skytjenester og driftsplattform', 'Nordlia fylkeskommune', 'Nordland', 35000000, 31, 88, 'Doffin + TED', ['skytjenester', 'IT-drift']],
    ['new', 'Innleie av IT-konsulenter, dynamisk innkjøpsordning', 'Solbakken helseforetak', 'Oslo', null, 19, 81, 'Doffin + TED', ['IT-konsulent'], { deadlineType: 'participation' }],
    ['new', 'Integrasjonsplattform for kommunale fagsystemer', 'Elvedal kommune', 'Innlandet', 6500000, 6, 76, 'Doffin', ['integrasjon']],
    ['new', 'Managed services for a public research network', 'Example Research Agency', 'Danmark', 18000000, 27, 68, 'TED', ['managed services']],
    ['new', 'Nytt saksbehandlingssystem', 'Granåsen kommune', 'Trøndelag', 4200000, 2, 55, 'Doffin', ['systemutvikling']],
    ['new', 'Anskaffelse av nettbrett til skoler', 'Storvann kommune', 'Agder', 2800000, 14, 31, 'Doffin', ['CPV 48000000']],
    ['bidding', 'Modernisering av intranett og samhandling', 'Havnes kommune', 'Rogaland', 5500000, 5, 91, 'Doffin', ['Microsoft 365', 'systemutvikling']],
    ['bidding', 'Rammeavtale for systemutvikling og forvaltning', 'Direktoratet for eksempler', 'Oslo', 60000000, 12, 86, 'Doffin + TED', ['systemutvikling', 'IT-konsulent']],
    ['bidding', 'Brukerstøtte og klientdrift', 'Bjørkelund videregående skole', 'Akershus', null, 1, 79, 'Doffin', ['IT-drift']],
    ['submitted', 'Migrering til sky og sikker drift', 'Lysfjell energiverk', 'Telemark', 9000000, -8, 89, 'Doffin + TED', ['skytjenester', 'IT-drift']],
    ['submitted', 'Datavarehus og analyseplattform', 'Vestre Eksempel IKS', 'Buskerud', 7400000, -15, 72, 'Doffin', ['integrasjon']],
    ['finished', 'IT-driftsavtale for interkommunalt samarbeid', 'Midtdalen IKS', 'Innlandet', 15000000, -70, 92, 'Doffin + TED', ['IT-drift'], { result: 'Vunnet' }],
    ['finished', 'Utvikling av selvbetjeningsportal', 'Sundøya kommune', 'Troms', 3900000, -52, 78, 'Doffin', ['systemutvikling'], { result: 'Tapt' }],
    ['finished', 'Nettverksutstyr og kabling', 'Tårnvik kommune', 'Østfold', 8100000, -30, 38, 'Doffin', ['CPV 72000000'], { result: 'Ikke aktuelt' }],
  ];

  return rows.map(([status, title, buyer, place, value, days, score, source, matches, extra = {}], i) => ({
    id: `demo-${i + 1}`,
    status, title, buyer, place, country: place === 'Danmark' ? 'DK' : 'NO', value, score, source, matches,
    deadlineInDays: days,
    publishedDaysAgo: Math.max(1, 4 + i - Math.min(days, 0)),
    deadlineType: 'tender', // 'tender' = bid deadline, 'participation' = deadline to ask to take part
    description: `Oppdiktet eksempel: ${buyer} ønsker tilbud på «${title}». Her kommer den korte beskrivelsen fra kunngjøringen.`,
    checklist: ['Les konkurransegrunnlaget', 'Sjekk kvalifikasjonskrav', 'Finn relevante referanser'],
    ...extra,
  }));
})();
