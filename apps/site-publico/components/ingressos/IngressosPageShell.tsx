"use client"

import React, { useState, useEffect } from "react"
import Image from "next/image"
import Link from "next/link"
import {
  Clock,
  Flame,
  UserCheck,
  Calendar,
  Compass,
  ShoppingBag,
  Check,
  Shield,
  DollarSign,
  PhoneCall,
  Plus,
  Minus,
  Trash2,
  Percent,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  MapPin,
  ArrowRight,
  CheckCircle2,
  Zap,
  MessageCircle,
} from "lucide-react"
import type { IngressosTicket } from "@/lib/ingressos/catalog-data"
import { formatIngressosPrice } from "@/lib/ingressos/catalog-data"
import type { ComboIaRecommendation } from "@/lib/ingressos/combo-recommendation"
import type {
  IngressosCitySlug,
  IngressosRapidoSlug,
  IngressosUrlIntent,
} from "@/lib/ingressos/query-intent"
import { useIngressosCart } from "./IngressosCartProvider"
import { useIngressosCheckoutFlow } from "./IngressosCheckoutFlowProvider"

type Props = {
  filteredTickets: IngressosTicket[]
  comboRecommendation: ComboIaRecommendation | null
  intent: IngressosUrlIntent
  onCityChange: (city: IngressosCitySlug) => void
  onRapidoChange: (rapido: IngressosRapidoSlug) => void
  onClearRapido: () => void
}

const PARTNER_HOTELS = [
  {
    name: "Hotel diRoma Fiori",
    location: "Caldas Novas â€¢ 1.2km do centro",
    rating: "4.8",
    reviews: "1.420 avaliações",
    features: "Parque aquÃ¡tico privativo incluso",
    price: "R$ 380",
    period: "/noite",
    image: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=500&h=300&fit=crop",
  },
  {
    name: "L'acqua DiRoma",
    location: "Caldas Novas â€¢ Jardins DiRoma",
    rating: "4.9",
    reviews: "2.100 avaliações",
    features: "Parque Jardins Acqua Park 24h",
    price: "R$ 420",
    period: "/noite",
    image: "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=500&h=300&fit=crop",
  },
  {
    name: "Resort Náutico",
    location: "Lago CorumbÃ¡ â€¢ Frente ao lago",
    rating: "4.7",
    reviews: "890 avaliações",
    features: "Passeios de barco e piscinas de borda infinita",
    price: "R$ 510",
    period: "/noite",
    image: "https://images.unsplash.com/photo-1540555700478-4be289fbecef?w=500&h=300&fit=crop",
  },
]

export function IngressosPageShell({
  filteredTickets,
  comboRecommendation,
  intent,
  onCityChange,
  onRapidoChange,
  onClearRapido,
}: Props) {
  const { state, summary, getQty, setQty, clearLine, setVisitDate, addComboRecommendation } =
    useIngressosCart()
  const { requestCheckout, dateRequiredVisible } = useIngressosCheckoutFlow()

  const [urgencySeconds, setUrgencySeconds] = useState(42 * 60 + 12)
  const [holdSeconds, setHoldSeconds] = useState(14 * 60 + 52)
  const [selectedHalfLaw, setSelectedHalfLaw] = useState<string[]>([])
  const [visitDateInput, setVisitDateInput] = useState(state.visitDateIso || "")

  useEffect(() => {
    const timer = setInterval(() => {
      setUrgencySeconds((prev) => (prev > 0 ? prev - 1 : 42 * 60))
      setHoldSeconds((prev) => (prev > 0 ? prev - 1 : 15 * 60))
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  const formatTimer = (totalSec: number) => {
    const m = Math.floor(totalSec / 60)
    const s = totalSec % 60
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
  }

  const handleDateChange = (val: string) => {
    setVisitDateInput(val)
    setVisitDate(val ? val : null)
  }

  const toggleHalfLaw = (key: string) => {
    setSelectedHalfLaw((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    )
  }

  return (
    <div
      data-testid="rsv-ingressos-shell"
      data-rsv-ingressos-shell
      className="min-h-screen bg-[#F8FAFC] text-slate-800 antialiased font-sans"
    >
      {/* ========================================================
          1. HEADER OFICIAL ESCURO RSV RESERVEI360 COM CALDAS AI
          ======================================================== */}
      <header className="bg-[#0B132B] text-white border-b border-slate-800/80 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* LOGO */}
          <div className="flex items-center gap-8">
            <Link href="/" className="flex items-center gap-2">
              <span className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-1.5">
                <span className="text-[#38BDF8]">RSV</span> Reservei<span className="text-amber-400">360</span>
              </span>
            </Link>
            <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-300">
              <Link href="/ingressos" className="text-white font-bold hover:text-white transition">
                Parques
              </Link>
              <a href="#combo-ia" className="hover:text-white transition">
                Combos
              </a>
              <Link href="/marketplace" className="hover:text-white transition">
                Hotéis
              </Link>
              <a href="#duvidas" className="hover:text-white transition">
                Dúvidas
              </a>
            </nav>
          </div>

          {/* AÇÕES DIREITA */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0284C7] text-white text-xs sm:text-sm font-semibold hover:bg-sky-600 transition shadow-sm"
            >
              <span>🤖</span> Caldas AI
            </button>
            <Link
              href="/login"
              className="hidden sm:inline-flex px-3.5 py-1.5 rounded-lg border border-slate-700 text-xs sm:text-sm font-semibold text-slate-200 hover:bg-slate-800 transition"
            >
              Log in
            </Link>
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById("resumo-compra")
                el?.scrollIntoView({ behavior: "smooth" })
              }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#16A34A] hover:bg-green-700 text-white text-xs sm:text-sm font-bold shadow-md transition active:scale-95"
            >
              <span>Ver ingressos</span>
            </button>
          </div>
        </div>

        {/* BARRA DE PESQUISA CENTRAL (EM CIMA DA BARRA DE CATEGORIAS) */}
        <div className="max-w-3xl mx-auto px-4 pb-4 pt-1">
          <div className="bg-white rounded-xl shadow-md border border-slate-200/90 py-1.5 px-3 flex items-center gap-2 text-slate-700">
            <span className="text-slate-400 text-sm">🔍</span>
            <input
              type="text"
              placeholder="Busque parque, hotel, destino, endereço ou empreendimento"
              className="w-full text-xs sm:text-sm text-slate-800 placeholder-slate-400 outline-none bg-transparent"
            />
            <div className="border-l border-slate-200 pl-2">
              <button
                type="button"
                className="p-1 text-slate-500 hover:text-slate-800 flex items-center gap-1 text-xs"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* 2. PÍLULA FLUTUANTE DE CATEGORIAS (EXATAMENTE COMO NO PRINT MEDIA_1796067577530.PNG) */}
        <div className="relative -mb-6 z-30 max-w-5xl mx-auto px-2">
          <div className="bg-white rounded-full shadow-xl border border-slate-200/90 px-3 py-1.5 flex items-center justify-between text-slate-700 text-xs select-none">
            {/* SETA ESQUERDA */}
            <button
              type="button"
              className="w-6 h-6 rounded-full border border-slate-200 bg-white text-slate-400 hover:text-slate-700 hover:border-slate-300 flex items-center justify-center shrink-0"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            {/* ITENS CENTRAIS */}
            <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar px-1">
              <button
                type="button"
                className="px-2.5 py-1 rounded-full text-slate-700 hover:bg-slate-50 flex items-center gap-1 font-medium whitespace-nowrap"
              >
                <span>🎡</span> Parques
              </button>

              {/* INGRESSOS ATIVO (FUNDO CINZA CLARO / BORDA SUAVE) */}
              <button
                type="button"
                className="px-3 py-1 rounded-xl bg-slate-100 text-slate-900 flex items-center gap-1.5 font-bold shadow-xs whitespace-nowrap"
              >
                <span>🎟️</span> Ingressos
              </button>

              {/* HOTÉIS COM BADGE COMBINAR HOSPEDAGEM */}
              <div className="relative flex items-center">
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#EA580C] text-white text-[8px] font-black px-1.5 py-0.2 rounded-full uppercase tracking-tighter shadow-xs whitespace-nowrap z-10">
                  Combinar Hospedagem
                </span>
                <button
                  type="button"
                  className="px-2.5 py-1 rounded-full text-slate-700 hover:bg-slate-50 flex items-center gap-1 font-medium whitespace-nowrap"
                >
                  <span>🏨</span> Hotéis
                </button>
              </div>

              <span className="text-slate-200 font-light">|</span>

              <button
                type="button"
                className="px-2.5 py-1 rounded-full text-slate-700 hover:bg-slate-50 flex items-center gap-1 font-medium whitespace-nowrap"
              >
                <span>🚌</span> Excursões
              </button>

              <span className="text-slate-200 font-light">|</span>

              <button
                type="button"
                className="px-2.5 py-1 rounded-full text-slate-700 hover:bg-slate-50 flex items-center gap-1 font-medium whitespace-nowrap"
              >
                <span>⭐</span> Atrações
              </button>

              <span className="text-slate-200 font-light">|</span>

              {/* COMBOS COM BADGE UPGRADE / ECONOMIZE */}
              <div className="relative flex items-center">
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#EA580C] text-white text-[8px] font-black px-1.5 py-0.2 rounded-full uppercase tracking-tighter shadow-xs whitespace-nowrap z-10">
                  Upgrade / Economize
                </span>
                <button
                  type="button"
                  className="px-2.5 py-1 rounded-full text-slate-700 hover:bg-slate-50 flex items-center gap-1 font-medium whitespace-nowrap"
                >
                  <span>🎁</span> Combos
                </button>
              </div>

              {/* MAIS DROPDOWN */}
              <button
                type="button"
                className="px-2 py-1 text-slate-600 hover:text-slate-900 flex items-center gap-0.5 whitespace-nowrap"
              >
                Mais <ChevronDown className="w-3 h-3" />
              </button>

              {/* FILTROS */}
              <button
                type="button"
                className="px-2 py-1 text-slate-600 hover:text-slate-900 whitespace-nowrap font-medium"
              >
                Filtros
              </button>

              {/* ME AJUDE A ESCOLHER PÍLULA */}
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById("me-ajude-escolher")
                  el?.scrollIntoView({ behavior: "smooth" })
                }}
                className="px-3 py-1 rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap font-medium shadow-xs"
              >
                Me ajude a escolher
              </button>
            </div>

            {/* SETA DIREITA */}
            <button
              type="button"
              className="w-6 h-6 rounded-full border border-slate-200 bg-white text-slate-400 hover:text-slate-700 hover:border-slate-300 flex items-center justify-center shrink-0"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* ========================================================
          3. BANNER HERO COM FOTO DOS TOBOÁGUAS & CARD FLUTUANTE
          ======================================================== */}
      <div className="relative bg-slate-900 overflow-hidden min-h-[380px] sm:min-h-[420px] flex flex-col justify-between pt-10 pb-6">
        <div className="absolute inset-0 w-full h-full z-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?w=1600&h=800&fit=crop"
            alt="Parques Aquáticos Caldas Novas e Rio Quente"
            className="w-full h-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/40 to-black/50" />
        </div>

        <div className="relative z-10 flex flex-col justify-between flex-1 max-w-7xl mx-auto px-4 sm:px-6 w-full">
          <div>
            <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight drop-shadow-md">
              Ingressos para Parques
            </h1>
            <p className="mt-2 text-base sm:text-lg font-medium text-slate-200 drop-shadow">
              Até 25% OFF + Entrada prioritária
            </p>
            <div className="mt-3 inline-flex items-center gap-1.5 bg-[#EA580C] text-white text-xs font-bold px-3 py-1 rounded-full shadow-md">
              <Clock className="w-3.5 h-3.5" />
              <span>Preço especial por mais {formatTimer(urgencySeconds)}</span>
            </div>
          </div>

          {/* CARD FLUTUANTE NO FUNDO DO HERO */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-white/95 backdrop-blur-md rounded-2xl p-3 sm:p-4 border border-white/40 shadow-2xl">
            <div className="md:col-span-4 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                DESTINO:
              </div>
              <div className="flex items-center justify-between text-slate-800 font-bold text-sm">
                <span>{intent.city === "rio-quente" ? "Rio Quente" : intent.city === "caldas-novas" ? "Caldas Novas" : "Multi-Destino"}</span>
                <span className="text-xs text-slate-400">▾</span>
              </div>
              <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                <span>⛅</span> Rio Quente • 24°C (Parcialmente nublado)
              </div>
            </div>

            <div className="md:col-span-4 bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  DATA DE IDA:
                </div>
                <input
                  type="date"
                  value={visitDateInput}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-800 outline-none w-full"
                />
              </div>
              <Calendar className="w-4 h-4 text-slate-500" />
            </div>

            <div className="md:col-span-4 bg-blue-50/80 border border-blue-100 rounded-xl p-2.5 flex items-center gap-3">
              <div className="flex -space-x-1.5 overflow-hidden">
                <span className="inline-block h-7 w-7 rounded-full bg-blue-600 text-white font-bold text-[10px] flex items-center justify-center ring-2 ring-white">
                  MS
                </span>
                <span className="inline-block h-7 w-7 rounded-full bg-amber-500 text-white font-bold text-[10px] flex items-center justify-center ring-2 ring-white">
                  JB
                </span>
              </div>
              <div className="text-xs text-blue-950 leading-tight">
                <strong>12 pessoas</strong> vendo ingressos agora
                <div className="text-[10px] text-slate-500">Maria de SP reservou há 7 min</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================
          4. BARRA DE PROVA SOCIAL E URGÊNCIA REFINADA (REQUISITO 1)
          ======================================================== */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-6 rounded-xl bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900 border border-blue-100 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-blue-500"></span>
            </span>
            <span>15 pessoas vendo ingressos agora</span>
          </div>
          <span className="hidden sm:block text-blue-300">•</span>
          <div className="flex items-center gap-2 text-slate-600 text-xs sm:text-sm">
            <span>🎟️</span> João de Brasília reservou há 11 min
          </div>
        </div>
      </div>

      {/* 4. CONTEÚDO PRINCIPAL - 3 COLUNAS */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* ========================================================
              COLUNA ESQUERDA (3 COLS): FILTROS, ESCOLHA RÃPIDA, WIZARD
              ======================================================== */}
          <aside className="lg:col-span-3 space-y-6">
            {/* DESTINOS */}
            <div id="destinos" className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <MapPin className="text-amber-500" /> Destinos
                </h3>
                <span className="text-xs text-blue-600 font-semibold cursor-pointer hover:underline">
                  Todos
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {[
                  { slug: "rio-quente", label: "Rio Quente", desc: "Hot Park & Resorts" },
                  { slug: "caldas-novas", label: "Caldas Novas", desc: "diRoma, Water Park & Lagoa" },
                  { slug: "ambos", label: "âœˆï¸ Multi-Destino", desc: "Passaporte completo" },
                ].map((item) => {
                  const isSelected = intent.city === item.slug
                  return (
                    <button
                      key={item.slug}
                      type="button"
                      onClick={() => onCityChange(item.slug as IngressosCitySlug)}
                      className={`w-full text-left p-3 rounded-xl border text-sm transition-all flex items-center justify-between ${
                        isSelected
                          ? "bg-blue-50/80 border-blue-600 text-blue-900 font-bold shadow-sm"
                          : "border-slate-200 hover:border-slate-300 text-slate-700 bg-white"
                      }`}
                    >
                      <div>
                        <div>{item.label}</div>
                        <div className="text-[11px] text-slate-400 font-normal">{item.desc}</div>
                      </div>
                      {isSelected && <Check className="text-blue-600 font-bold text-base" />}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* ESCOLHA RÃPIDA */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 border-b border-slate-100 pb-3">
                <Zap className="text-amber-500" /> Escolha RÃ¡pida
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { slug: "custo-beneficio", label: "Melhor custo-benefício", icon: "ðŸ’Ž", color: "hover:bg-emerald-50" },
                  { slug: "criancas", label: "Vou com crianças", icon: "ðŸ‘¶", color: "hover:bg-amber-50" },
                  { slug: "popular", label: "Mais popular", icon: "ðŸ”¥", color: "hover:bg-red-50" },
                  { slug: "combo", label: "Quero combo", icon: "âœ¨", color: "hover:bg-blue-50" },
                ].map((item) => {
                  const isSelected = intent.rapido === item.slug
                  return (
                    <button
                      key={item.slug}
                      type="button"
                      onClick={() => (isSelected ? onClearRapido() : onRapidoChange(item.slug as IngressosRapidoSlug))}
                      className={`p-2.5 rounded-xl border text-xs text-left transition-all ${
                        isSelected
                          ? "bg-amber-500 border-amber-500 text-white font-bold shadow-sm"
                          : "border-slate-200 text-slate-700 " + item.color
                      }`}
                    >
                      <div className="text-base mb-1">{item.icon}</div>
                      <div className="leading-snug">{item.label}</div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* WIZARD: ME AJUDE A ESCOLHER */}
            <div className="bg-gradient-to-br from-blue-900 to-indigo-900 text-white rounded-2xl p-5 shadow-md space-y-4 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/10 rounded-full blur-2xl pointer-events-none" />
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
                <Compass /> Quiz Inteligente
              </div>
              <h4 className="text-lg font-extrabold leading-snug">
                Me ajude a escolher o parque ideal
              </h4>
              <p className="text-xs text-blue-200 leading-relaxed">
                Responda 3 perguntas rÃ¡pidas e nosso motor de IA indica a melhor atraÃ§Ã£o para seu grupo.
              </p>
              <button
                type="button"
                onClick={() => onRapidoChange("combo")}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-md transition active:scale-95 flex items-center justify-center gap-2"
              >
                Iniciar Quiz (30s) <ArrowRight />
              </button>
            </div>

            {/* FILTRO MEIA-ENTRADA LEGAL */}
            <div id="meia-entrada" className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 border-b border-slate-100 pb-3">
                <Percent className="text-amber-500" /> Meia-Entrada Legal
              </h3>
              <div className="space-y-2 text-xs text-slate-600">
                {[
                  { id: "estudante", label: "Estudante (Lei Federal 12.933)" },
                  { id: "idoso", label: "Idosos 60+ anos (Estatuto)" },
                  { id: "pcd", label: "PCD e Acompanhante" },
                  { id: "professores", label: "Professores e Educadores" },
                ].map((rule) => (
                  <label
                    key={rule.id}
                    className="flex items-center gap-2.5 cursor-pointer hover:text-slate-900 select-none py-1"
                  >
                    <input
                      type="checkbox"
                      checked={selectedHalfLaw.includes(rule.id)}
                      onChange={() => toggleHalfLaw(rule.id)}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>{rule.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </aside>

          {/* ========================================================
              COLUNA CENTRAL (6 COLS): COMBO IA, GRID INGRESSOS, HOTÃ‰IS
              ======================================================== */}
          <section className="lg:col-span-6 space-y-8">
            {/* ========================================================
                4. O COMBO IA COM BORDA NEON DOURADA E QUADROS BRILHOSOS (MOCKUP OFICIAL)
                ======================================================== */}
            <div
              id="combo-ia"
              className="relative overflow-hidden rounded-2xl bg-[#0D1527] p-5 sm:p-6 border-2 border-amber-400 shadow-[0_0_25px_rgba(251,191,36,0.25)] transition hover:shadow-[0_0_35px_rgba(251,191,36,0.4)]"
            >
              {/* EFEITO DE BRILHO DOURADO SUAVE EM VOLTA */}
              <div className="pointer-events-none absolute -inset-0.5 rounded-2xl bg-gradient-to-r from-amber-400/20 via-amber-200/10 to-amber-400/20 blur-sm -z-10" />

              <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
                {/* LADO ESQUERDO: HEADER IA, TÍTULO, DESCRIÇÃO E MINI-GRID 4 FOTOS */}
                <div className="space-y-3 flex-1 min-w-0">
                  {/* TAGS TOPO: ROBÔ + TEXTO DOURADO + PÍLULA 92% MATCH */}
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <span className="text-lg">🤖</span>
                      <span className="font-extrabold text-xs tracking-wider uppercase text-amber-400">
                        COMBO IA — SUGESTÃO INTELIGENTE
                      </span>
                    </div>

                    <span className="px-2.5 py-0.5 rounded-full border border-sky-400/40 bg-sky-950/60 text-sky-400 text-[10px] font-bold tracking-tight">
                      92% Match
                    </span>
                  </div>

                  {/* TÍTULO */}
                  <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                    Combo 3 Parques — Semana Completa
                  </h3>

                  {/* TEXTO DE APOIO */}
                  <p className="text-xs text-slate-300 leading-relaxed max-w-xl">
                    A IA analisou os parques e sugere a melhor combinação para 2 dias completos em Caldas e Rio Quente.
                  </p>

                  {/* MINI-GRID COM 4 QUADROS DE IMAGENS COM BORDA DOURADA BRILHOSA */}
                  <div className="grid grid-cols-4 gap-2.5 pt-1.5 max-w-sm">
                    {[
                      {
                        name: "Hot Park",
                        img: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=200&h=150&fit=crop",
                      },
                      {
                        name: "diRoma",
                        img: "https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?w=200&h=150&fit=crop",
                      },
                      {
                        name: "Water Park",
                        img: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=200&h=150&fit=crop",
                      },
                      {
                        name: "Lagoa",
                        img: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?w=200&h=150&fit=crop",
                      },
                    ].map((item) => (
                      <div
                        key={item.name}
                        className="group relative h-14 rounded-xl overflow-hidden border border-amber-400/80 shadow-[0_0_8px_rgba(251,191,36,0.3)] bg-slate-900 transition hover:scale-105 hover:border-amber-300 hover:shadow-[0_0_14px_rgba(251,191,36,0.6)]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.img}
                          alt={item.name}
                          className="w-full h-full object-cover opacity-75 group-hover:opacity-90 transition"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex items-end p-1">
                          <span className="text-[10px] font-bold text-white truncate drop-shadow">
                            {item.name}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* LADO DIREITO: PREÇOS, DESCONTO E BOTÃO DOURADO */}
                <div className="flex flex-col items-start lg:items-end gap-3 w-full lg:w-auto shrink-0 pt-2 lg:pt-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400 line-through">
                      R$ 565,00
                    </span>
                    <span className="bg-[#3D2E14] text-amber-400 border border-amber-500/40 text-[11px] font-bold px-2 py-0.5 rounded-md shadow-xs">
                      -15%
                    </span>
                  </div>

                  <div className="text-3xl sm:text-4xl font-black text-white tracking-tight drop-shadow-md">
                    R$ 480,00
                  </div>

                  {/* BOTÃO DOURADO BRILHOSO COM ÍCONE DE CARRINHO */}
                  <button
                    type="button"
                    onClick={() => {
                      if (comboRecommendation) {
                        addComboRecommendation(comboRecommendation)
                      } else {
                        setQty("hot-park", (getQty("hot-park") || 0) + 1)
                        setQty("diroma-acqua-park", (getQty("diroma-acqua-park") || 0) + 1)
                      }
                    }}
                    className="w-full sm:w-auto px-7 py-3 rounded-xl bg-gradient-to-b from-[#FBBF24] via-[#F59E0B] to-[#D97706] hover:from-[#FCD34D] hover:to-[#F59E0B] text-slate-950 font-black text-sm shadow-[0_0_18px_rgba(245,158,11,0.45)] hover:shadow-[0_0_24px_rgba(245,158,11,0.65)] transition active:scale-95 flex items-center justify-center gap-2"
                  >
                    <span>🛒</span>
                    <span>Quero esse Combo!</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 2. LISTA / GRID DE INGRESSOS INDIVIDUAIS */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-slate-900 text-lg sm:text-xl">
                  Ingressos DisponÃ­veis
                </h3>
                <span className="text-xs text-slate-500">
                  Mostrando {filteredTickets.length} atraÃ§Ãµes
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {filteredTickets.map((ticket) => {
                  const qty = getQty(ticket.id)
                  return (
                    <div
                      key={ticket.id}
                      className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden hover:shadow-md transition-shadow flex flex-col sm:flex-row group"
                    >
                      {/* IMAGEM DO INGRESSO */}
                      <div className="relative w-full sm:w-48 h-44 sm:h-auto shrink-0 bg-slate-100">
                        <Image
                          src={ticket.image}
                          alt={ticket.name}
                          fill
                          className="object-cover group-hover:scale-105 transition duration-500"
                        />
                        {ticket.discount && ticket.discount > 0 && (
                          <div className="absolute top-2 left-2 bg-red-600 text-white text-[11px] font-black px-2 py-0.5 rounded-md shadow">
                            -{ticket.discount}% OFF
                          </div>
                        )}
                        {ticket.popular && (
                          <div className="absolute top-2 right-2 bg-amber-500 text-white text-[11px] font-black px-2 py-0.5 rounded-md shadow">
                            Popular
                          </div>
                        )}
                      </div>

                      {/* DETALHES DO INGRESSO */}
                      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                            <span className="flex items-center gap-1">
                              <MapPin className="text-amber-500" /> {ticket.location}
                            </span>
                            <span>â€¢</span>
                            <span className="flex items-center gap-1">
                              <Clock /> {ticket.duration}
                            </span>
                          </div>
                          <h4 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                            {ticket.name}
                          </h4>
                          <p className="mt-1 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                            {ticket.description}
                          </p>

                          {/* RECURSOS / TAGS */}
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {ticket.features.slice(0, 3).map((feat, i) => (
                              <span
                                key={i}
                                className="inline-block bg-slate-100 text-slate-600 text-[10px] font-medium px-2 py-0.5 rounded-md"
                              >
                                {feat}
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* VALOR E AÃ‡Ã•ES */}
                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                          <div>
                            {ticket.originalPrice && (
                              <span className="text-xs text-slate-400 line-through block">
                                R$ {ticket.originalPrice.toFixed(2)}
                              </span>
                            )}
                            <div className="text-xl sm:text-2xl font-black text-slate-900">
                              {formatIngressosPrice(ticket.price)}
                            </div>
                          </div>

                          {qty > 0 ? (
                            <div className="flex items-center gap-2 bg-blue-50 border border-blue-200 rounded-xl p-1">
                              <button
                                type="button"
                                onClick={() => setQty(ticket.id, qty - 1)}
                                className="w-8 h-8 rounded-lg bg-white text-slate-700 font-bold flex items-center justify-center shadow-sm hover:bg-slate-50 transition"
                              >
                                <Minus />
                              </button>
                              <span className="w-6 text-center text-sm font-bold text-blue-900">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => setQty(ticket.id, qty + 1)}
                                className="w-8 h-8 rounded-lg bg-blue-600 text-white font-bold flex items-center justify-center shadow-sm hover:bg-blue-700 transition"
                              >
                                <Plus />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setQty(ticket.id, 1)}
                              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-sm transition active:scale-95 flex items-center gap-1.5"
                            >
                              <Plus /> Adicionar
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* 3. VITRINE DE HOTÃ‰IS PARCEIROS */}
            <div id="hoteis" className="bg-slate-50 rounded-3xl p-6 border border-slate-200 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base sm:text-lg">
                    ðŸ¨ Hotéis & Resorts com Ingressos Inclusos
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Hospede-se nos melhores complexos termais com tarifas negociadas.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {PARTNER_HOTELS.map((hotel, idx) => (
                  <div
                    key={idx}
                    className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm hover:shadow transition flex flex-col"
                  >
                    <div className="relative h-28 w-full bg-slate-100">
                      <Image src={hotel.image} alt={hotel.name} fill className="object-cover" />
                      <div className="absolute top-2 right-2 bg-black/60 backdrop-blur-md text-white text-[10px] font-bold px-2 py-0.5 rounded-md">
                        ★ {hotel.rating}
                      </div>
                    </div>
                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-slate-900 text-xs sm:text-sm leading-tight">
                          {hotel.name}
                        </h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">{hotel.location}</p>
                        <p className="text-[11px] text-emerald-600 font-medium mt-1">
                          {hotel.features}
                        </p>
                      </div>
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                        <div>
                          <span className="text-xs font-bold text-slate-900">{hotel.price}</span>
                          <span className="text-[10px] text-slate-400">{hotel.period}</span>
                        </div>
                        <Link
                          href="/marketplace"
                          className="text-[11px] font-bold text-blue-600 hover:underline flex items-center gap-0.5"
                        >
                          Ver <ChevronRight />
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ========================================================
              COLUNA DIREITA (3 COLS): RESUMO COMPRA STICKY, CALDAS AI
              ======================================================== */}
          <aside id="resumo-compra" className="lg:col-span-3 space-y-6">
            <div className="sticky top-20 bg-white rounded-3xl p-5 border-2 border-blue-600/20 shadow-xl space-y-5">
              {/* TICKET HOLD TIMER */}
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-center space-y-1">
                <div className="text-xs font-bold text-amber-900 flex items-center justify-center gap-1.5">
                  <Clock className="animate-pulse text-amber-600" />
                  <span>Ticket Hold: Ingressos Reservados</span>
                </div>
                <div className="text-xl font-black text-amber-700 tracking-wider">
                  {formatTimer(holdSeconds)}
                </div>
                <div className="w-full bg-amber-200/60 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-amber-500 h-full transition-all duration-1000"
                    style={{ width: `${(holdSeconds / (15 * 60)) * 100}%` }}
                  />
                </div>
                <p className="text-[10px] text-amber-800/80">
                  Preços garantidos atÃ© o fim do cronÃ´metro
                </p>
              </div>

              {/* TÃTULO E QUANTIDADE */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-extrabold text-slate-900 text-base">Resumo da Compra</h3>
                <span className="text-xs bg-slate-100 text-slate-700 font-bold px-2 py-0.5 rounded-full">
                  {summary.totalItems} {summary.totalItems === 1 ? "item" : "itens"}
                </span>
              </div>

              {/* SELETOR DE DATA DE VISITA */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Calendar className="text-blue-600" /> Data da Visita
                  </span>
                  {dateRequiredVisible && !visitDateInput && (
                    <span className="text-[10px] text-red-600 font-semibold">ObrigatÃ³rio</span>
                  )}
                </label>
                <input
                  type="date"
                  value={visitDateInput}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className={`w-full text-xs font-medium px-3 py-2 rounded-xl border transition ${
                    dateRequiredVisible && !visitDateInput
                      ? "border-red-500 bg-red-50/50"
                      : "border-slate-200 focus:border-blue-600"
                  }`}
                />
              </div>

              {/* ITENS NO CARRINHO */}
              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {(Object.keys(state.lines).length === 0) ? (
                  <div className="text-center py-8 text-slate-400 space-y-2">
                    <ShoppingBag className="text-3xl mx-auto stroke-1" />
                    <p className="text-xs">Seu carrinho estÃ¡ vazio.</p>
                    <p className="text-[11px] text-slate-400">Escolha uma atraÃ§Ã£o ao lado.</p>
                  </div>
                ) : (
                  Object.values(state.lines).map((line) => (
                    <div
                      key={line.ticketId}
                      className="flex items-center justify-between gap-2 p-2.5 bg-slate-50 rounded-xl border border-slate-100 text-xs"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-slate-800 truncate">{line.ticketId}</div>
                        <div className="text-[11px] text-slate-500">
                          {line.qty}x R$ {line.unitPrice.toFixed(2)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setQty(line.ticketId, line.qty - 1)}
                          className="w-5 h-5 rounded bg-white border border-slate-200 flex items-center justify-center font-bold text-slate-700 hover:bg-slate-100"
                        >
                          -
                        </button>
                        <span className="w-4 text-center font-bold text-slate-800">{line.qty}</span>
                        <button
                          type="button"
                          onClick={() => setQty(line.ticketId, line.qty + 1)}
                          className="w-5 h-5 rounded bg-white border border-slate-200 flex items-center justify-center font-bold text-slate-700 hover:bg-slate-100"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => clearLine(line.ticketId)}
                          className="text-slate-400 hover:text-red-600 ml-1 p-1"
                        >
                          <Trash2 />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* TOTAIS */}
              {(Object.keys(state.lines).length > 0) && (
                <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>Subtotal:</span>
                    <span>R$ {summary.subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-base font-black text-slate-900 pt-2 border-t border-slate-100">
                    <span>Total Final:</span>
                    <span className="text-xl text-blue-900">
                      R$ {summary.subtotal.toFixed(2)}
                    </span>
                  </div>
                </div>
              )}

              {/* BOTÃƒO PRINCIPAL DE CHECKOUT */}
              <button
                type="button"
                onClick={requestCheckout}
                disabled={(Object.keys(state.lines).length === 0)}
                className={`w-full py-3.5 px-4 rounded-2xl font-extrabold text-sm shadow-lg transition active:scale-95 flex items-center justify-center gap-2 ${
                  (Object.keys(state.lines).length === 0)
                    ? "bg-slate-200 text-slate-400 cursor-not-allowed shadow-none"
                    : "bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white shadow-emerald-500/30"
                }`}
              >
                <span>Ir para o Pagamento (Pix Rápido)</span>
                <ArrowRight />
              </button>

              <div className="flex items-center justify-center gap-3 text-[11px] text-slate-400 pt-1">
                <span className="flex items-center gap-1">
                  <Shield className="text-emerald-500" /> Compra Segura
                </span>
                <span>â€¢</span>
                <span>Voucher Imediato</span>
              </div>

              {/* WIDGET ALEX CALDAS AI */}
              <div className="pt-4 border-t border-slate-100">
                <div className="bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-100 rounded-2xl p-3.5 flex items-start gap-3">
                  <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-black shrink-0 shadow-md">
                    AL
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-900">Alex â€¢ Especialista</h4>
                      <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                      Dúvidas sobre qual parque escolher para a sua família?
                    </p>
                    <a
                      href="https://wa.me/5564993197368?text=Ol%C3%A1%20Alex,%20preciso%20de%20ajuda%20para%20escolher%20os%20ingressos"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800"
                    >
                      <MessageCircle className="text-sm" /> Chamar no WhatsApp
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* 5. RODAPÃ‰ INSTITUCIONAL COM SELOS DE GARANTIA */}
      <footer className="mt-16 bg-white border-t border-slate-200 py-12 px-4">
        <div className="max-w-7xl mx-auto space-y-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            <div className="space-y-1">
              <div className="w-10 h-10 mx-auto rounded-full bg-blue-50 text-blue-600 flex items-center justify-center text-lg">
                <Shield />
              </div>
              <h5 className="font-bold text-slate-900 text-xs sm:text-sm">Pagamento 100% Seguro</h5>
              <p className="text-[11px] text-slate-500">Criptografia SSL e Mercado Pago</p>
            </div>
            <div className="space-y-1">
              <div className="w-10 h-10 mx-auto rounded-full bg-amber-50 text-amber-600 flex items-center justify-center text-lg">
                <DollarSign />
              </div>
              <h5 className="font-bold text-slate-900 text-xs sm:text-sm">Melhor Preço Garantido</h5>
              <p className="text-[11px] text-slate-500">Tarifas diretas sem intermediÃ¡rios</p>
            </div>
            <div className="space-y-1">
              <div className="w-10 h-10 mx-auto rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center text-lg">
                <PhoneCall />
              </div>
              <h5 className="font-bold text-slate-900 text-xs sm:text-sm">Suporte 24/7 em Caldas</h5>
              <p className="text-[11px] text-slate-500">Equipe local pronta para te atender</p>
            </div>
            <div className="space-y-1">
              <div className="w-10 h-10 mx-auto rounded-full bg-purple-50 text-purple-600 flex items-center justify-center text-lg">
                <CheckCircle2 />
              </div>
              <h5 className="font-bold text-slate-900 text-xs sm:text-sm">Cancelamento Fácil</h5>
              <p className="text-[11px] text-slate-500">AtÃ© 24h antes sem complicaÃ§Ã£o</p>
            </div>
          </div>

          <div className="pt-8 border-t border-slate-100 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-400">
            <p>© 2026 Reservei360 Viagens & Turismo LTDA. Todos os direitos reservados.</p>
            <p>CNPJ: 50.493.585/0001-34 â€¢ Caldas Novas - GO</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
