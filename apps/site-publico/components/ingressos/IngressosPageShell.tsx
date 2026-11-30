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
  ChevronRight,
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
    reviews: "1.420 avaliaÃ§Ãµes",
    features: "Parque aquÃ¡tico privativo incluso",
    price: "R$ 380",
    period: "/noite",
    image: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=500&h=300&fit=crop",
  },
  {
    name: "L'acqua DiRoma",
    location: "Caldas Novas â€¢ Jardins DiRoma",
    rating: "4.9",
    reviews: "2.100 avaliaÃ§Ãµes",
    features: "Parque Jardins Acqua Park 24h",
    price: "R$ 420",
    period: "/noite",
    image: "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=500&h=300&fit=crop",
  },
  {
    name: "Resort NÃ¡utico",
    location: "Lago CorumbÃ¡ â€¢ Frente ao lago",
    rating: "4.7",
    reviews: "890 avaliaÃ§Ãµes",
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
      {/* 1. BARRA SUPERIOR DE URGÃŠNCIA */}
      <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white text-xs sm:text-sm font-semibold py-2 px-4 shadow-sm flex flex-wrap items-center justify-center gap-3 sm:gap-6 text-center">
        <span className="flex items-center gap-1.5 bg-black/20 px-2.5 py-0.5 rounded-full">
          <Clock className="animate-spin text-white" /> PreÃ§o especial por mais{" "}
          <strong className="tracking-wider">{formatTimer(urgencySeconds)}</strong>
        </span>
        <span className="hidden md:flex items-center gap-1.5">
          <Flame className="text-yellow-300" /> 16 pessoas vendo ingressos agora
        </span>
        <span className="flex items-center gap-1 text-white/95">
          <UserCheck /> Camila de BH reservou hÃ¡ 3 min
        </span>
      </div>

      {/* 2. HEADER NAVEGAÃ‡ÃƒO COMPLETA */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <Link href="/" className="flex items-center gap-2">
              <span className="text-2xl font-black tracking-tight text-blue-900">
                Reservei<span className="text-amber-500">360</span>
              </span>
            </Link>
            <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
              <a href="#destinos" className="text-blue-600 hover:text-blue-700 transition font-bold">
                Parques
              </a>
              <a href="#combo-ia" className="hover:text-blue-600 transition">
                Combos
              </a>
              <a href="#hoteis" className="hover:text-blue-600 transition">
                HotÃ©is
              </a>
              <a href="#meia-entrada" className="hover:text-blue-600 transition">
                DÃºvidas
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 text-xs sm:text-sm font-semibold border border-blue-200 hover:bg-blue-100 transition shadow-sm"
            >
              <span>ðŸ¤–</span> Caldas AI
            </button>
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById("resumo-compra")
                el?.scrollIntoView({ behavior: "smooth" })
              }}
              className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-bold shadow-md shadow-amber-500/20 transition active:scale-95"
            >
              <ShoppingBag />
              <span>Checkout ({summary.totalItems})</span>
            </button>
          </div>
        </div>
      </header>

      {/* 3. HERO / CABEÃ‡ALHO DA SEÃ‡ÃƒO */}
      <div className="bg-gradient-to-b from-blue-900 via-blue-950 to-slate-900 text-white pt-8 pb-12 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-300 text-xs font-semibold uppercase tracking-wider mb-3">
                <Zap className="text-amber-400" /> Tarifas Oficiais Garantidas
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight">
                Ingressos para Parques AquÃ¡ticos
              </h1>
              <p className="mt-2 text-slate-300 text-sm sm:text-base max-w-2xl">
                Hot Park, diRoma Acqua Park, Water Park e muito mais. Economize em combos inteligentes e
                receba o voucher no WhatsApp instantaneamente.
              </p>
            </div>
            <div className="flex items-center gap-4 bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10 self-start md:self-auto">
              <div className="text-amber-400 text-2xl font-black">4.9 â˜…</div>
              <div className="text-xs text-slate-200 leading-tight">
                <strong>+48.000 clientes</strong>
                <br />
                satisfeitos em 2026
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4. CONTEÃšDO PRINCIPAL - 3 COLUNAS */}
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
                  { slug: "custo-beneficio", label: "Melhor custo-benefÃ­cio", icon: "ðŸ’Ž", color: "hover:bg-emerald-50" },
                  { slug: "criancas", label: "Vou com crianÃ§as", icon: "ðŸ‘¶", color: "hover:bg-amber-50" },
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
            {/* 1. BANNER COMBO IA (92% MATCH) */}
            <div
              id="combo-ia"
              className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-blue-950 to-slate-950 text-white border-2 border-amber-500/40 shadow-xl"
            >
              <div className="absolute top-3 right-4 z-10 flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500 text-white font-extrabold text-xs shadow-md">
                <Zap /> 92% Match
              </div>

              <div className="p-6 md:p-8 space-y-6">
                <div>
                  <span className="text-amber-400 font-black tracking-widest text-xs uppercase flex items-center gap-1.5 mb-1">
                    <span>âœ¨</span> RecomendaÃ§Ã£o Personalizada Caldas AI
                  </span>
                  <h3 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                    Combo Hot Park + diRoma Acqua Park
                  </h3>
                  <p className="mt-1 text-slate-300 text-sm">
                    A dobradinha perfeita para aproveitar Ã¡guas quentes e toboÃ¡guas em 2 dias completos.
                  </p>
                </div>

                {/* IMAGENS DO COMBO */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="relative h-32 sm:h-36 rounded-2xl overflow-hidden border border-white/10 group">
                    <Image
                      src="https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=500&h=300&fit=crop"
                      alt="Hot Park"
                      fill
                      className="object-cover group-hover:scale-105 transition duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-2.5">
                      <span className="text-xs font-bold text-white">Hot Park (Rio Quente)</span>
                    </div>
                  </div>
                  <div className="relative h-32 sm:h-36 rounded-2xl overflow-hidden border border-white/10 group">
                    <Image
                      src="https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?w=500&h=300&fit=crop"
                      alt="diRoma Acqua Park"
                      fill
                      className="object-cover group-hover:scale-105 transition duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-2.5">
                      <span className="text-xs font-bold text-white">diRoma Acqua Park</span>
                    </div>
                  </div>
                </div>

                {/* BENEFÃCIOS DO COMBO */}
                <div className="grid grid-cols-2 gap-2 text-xs text-slate-200">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="text-emerald-400 shrink-0" />
                    <span>2 dias de acesso livre</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="text-emerald-400 shrink-0" />
                    <span>Economia de R$ 85,00</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="text-emerald-400 shrink-0" />
                    <span>Voucher Ãºnico no celular</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="text-emerald-400 shrink-0" />
                    <span>Cancelamento grÃ¡tis atÃ© 24h</span>
                  </div>
                </div>

                {/* PREÃ‡O E BOTÃƒO */}
                <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="text-xs text-slate-400 line-through">De R$ 565,00</span>
                    <div className="text-3xl font-black text-white flex items-baseline gap-1">
                      R$ 480<span className="text-lg font-bold text-amber-400">,00</span>
                    </div>
                    <span className="text-[11px] text-emerald-400 font-semibold">15% de desconto no combo</span>
                  </div>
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
                    className="px-6 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-sm shadow-lg shadow-amber-500/30 transition active:scale-95 flex items-center gap-2"
                  >
                    <span>Quero esse Combo!</span>
                    <ArrowRight />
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
                    ðŸ¨ HotÃ©is & Resorts com Ingressos Inclusos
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
                        â˜… {hotel.rating}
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
                  PreÃ§os garantidos atÃ© o fim do cronÃ´metro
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
                <span>Ir para o Pagamento (Pix RÃ¡pido)</span>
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
                      DÃºvidas sobre qual parque escolher para a sua famÃ­lia?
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
              <h5 className="font-bold text-slate-900 text-xs sm:text-sm">Melhor PreÃ§o Garantido</h5>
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
              <h5 className="font-bold text-slate-900 text-xs sm:text-sm">Cancelamento FÃ¡cil</h5>
              <p className="text-[11px] text-slate-500">AtÃ© 24h antes sem complicaÃ§Ã£o</p>
            </div>
          </div>

          <div className="pt-8 border-t border-slate-100 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-400">
            <p>Â© 2026 Reservei360 Viagens & Turismo LTDA. Todos os direitos reservados.</p>
            <p>CNPJ: 50.493.585/0001-34 â€¢ Caldas Novas - GO</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
