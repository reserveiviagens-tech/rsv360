'use client';

import { useMemo, useState } from 'react';
import { Users, Search, Filter, ShieldCheck, Building2, Ticket, ArrowUpRight } from 'lucide-react';

type BusinessUnit = 'b2c' | 'b2b';

const audiences = [
  { id: 'B2C-01', unit: 'b2c' as const, name: 'Famílias — parques e férias', platform: 'Google Ads / Meta Ads', intent: 'Compra de ingressos e combos', status: 'Planejado' },
  { id: 'B2C-02', unit: 'b2c' as const, name: 'Casais — águas termais e descanso', platform: 'Google Ads / Meta Ads', intent: 'Experiências e hospedagem', status: 'Planejado' },
  { id: 'B2C-03', unit: 'b2c' as const, name: 'Visitantes e interessados em ingressos', platform: 'Seus dados / Públicos personalizados', intent: 'Remarketing com consentimento válido', status: 'A validar' },
  { id: 'B2C-04', unit: 'b2c' as const, name: 'Jovens — aventura e lazer', platform: 'Google Ads / Meta Ads', intent: 'Ingressos individuais e grupos', status: 'Planejado' },
  { id: 'B2B-01', unit: 'b2b' as const, name: 'Proprietários e gestores de agências', platform: 'Google Ads / Meta Ads', intent: 'Demonstração RSV360', status: 'Planejado' },
  { id: 'B2B-02', unit: 'b2b' as const, name: 'Gestores de hotéis, parques e receptivos', platform: 'Google Ads / Meta Ads', intent: 'Lead empresarial qualificado', status: 'Planejado' },
  { id: 'B2B-03', unit: 'b2b' as const, name: 'Visitantes da solução RSV360', platform: 'Seus dados / Públicos personalizados', intent: 'Retomar interesse comercial', status: 'A validar' },
];

export default function MarketingAudiencesPage() {
  const [unit, setUnit] = useState<BusinessUnit>('b2c');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('Todos');
  const filtered = useMemo(() => audiences.filter((item) =>
    item.unit === unit &&
    (status === 'Todos' || item.status === status) &&
    (item.name.toLowerCase().includes(query.toLowerCase()) || item.intent.toLowerCase().includes(query.toLowerCase()))
  ), [unit, query, status]);

  return (
    <main className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-violet-700">Central de Marketing / Públicos</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Gestão de públicos</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">Organize audiências por unidade de negócio, intenção comercial e plataforma. Esta primeira versão é um catálogo de planejamento; ainda não sincroniza públicos com Google ou Meta.</p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          <ShieldCheck className="h-4 w-4" /> Separação B2C / B2B
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2">
        <button onClick={() => setUnit('b2c')} className={`rounded-xl border p-4 text-left transition ${unit === 'b2c' ? 'border-violet-400 bg-violet-50 ring-2 ring-violet-100' : 'border-slate-200 bg-white hover:border-violet-200'}`}>
          <div className="flex items-center justify-between"><Ticket className="h-5 w-5 text-violet-700" /><span className="text-xs font-semibold text-violet-700">B2C</span></div>
          <h2 className="mt-3 font-semibold text-slate-900">Reservei Viagens</h2>
          <p className="mt-1 text-sm text-slate-600">Turistas, famílias, casais, parques, ingressos e hospedagem.</p>
        </button>
        <button onClick={() => setUnit('b2b')} className={`rounded-xl border p-4 text-left transition ${unit === 'b2b' ? 'border-sky-400 bg-sky-50 ring-2 ring-sky-100' : 'border-slate-200 bg-white hover:border-sky-200'}`}>
          <div className="flex items-center justify-between"><Building2 className="h-5 w-5 text-sky-700" /><span className="text-xs font-semibold text-sky-700">B2B</span></div>
          <h2 className="mt-3 font-semibold text-slate-900">RSV360 / SaaS CRM</h2>
          <p className="mt-1 text-sm text-slate-600">Agências, operadoras, hotéis, parques e gestores do turismo.</p>
        </button>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <span className="sr-only">Buscar públicos</span>
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por público ou intenção..." className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <Filter className="h-4 w-4" />
            <span className="sr-only">Filtrar status</span>
            <select value={status} onChange={(event) => setStatus(event.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
              <option>Todos</option><option>Planejado</option><option>A validar</option>
            </select>
          </label>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead><tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500"><th className="px-3 py-3">Identificador</th><th className="px-3 py-3">Público</th><th className="px-3 py-3">Plataformas / origem</th><th className="px-3 py-3">Objetivo</th><th className="px-3 py-3">Situação</th></tr></thead>
            <tbody>{filtered.map((item) => <tr key={item.id} className="border-b border-slate-100 last:border-0"><td className="px-3 py-4 font-mono text-xs text-slate-500">{item.id}</td><td className="px-3 py-4 font-medium text-slate-900">{item.name}</td><td className="px-3 py-4 text-slate-600">{item.platform}</td><td className="px-3 py-4 text-slate-600">{item.intent}</td><td className="px-3 py-4"><span className={`rounded-full px-2 py-1 text-xs font-medium ${item.status === 'A validar' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>{item.status}</span></td></tr>)}</tbody>
          </table>
          {filtered.length === 0 && <p className="py-10 text-center text-sm text-slate-500">Nenhum público encontrado para este filtro.</p>}
        </div>
      </section>

      <aside className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        <strong>Próxima etapa de integração</strong>
        <p className="mt-1">Definir esquema de dados, consentimento, regras de inclusão/exclusão e mapeamento de eventos antes de conectar APIs publicitárias ou ativar sincronizações.</p>
        <a href="/marketing/campaigns" className="mt-3 inline-flex items-center gap-1 font-semibold text-amber-900 hover:underline">Ir para campanhas <ArrowUpRight className="h-4 w-4" /></a>
      </aside>
    </main>
  );
}
