'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import ProtectedRoute from '../src/components/ProtectedRoute';
import {
  Building2,
  Handshake,
  DollarSign,
  Calendar,
  Users,
  Search,
  Filter,
  ArrowRight,
  TrendingUp,
  Percent,
  CheckCircle2,
  RefreshCw,
  Calculator,
  Bed,
  MapPin,
  ExternalLink,
} from 'lucide-react';
import { Button } from '../src/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../src/components/ui/Card';
import { Badge } from '../src/components/ui/Badge';
import { Input } from '../src/components/ui/Input';
import { toast } from 'react-hot-toast';
import { api } from '../src/services/apiClient';
import { motion, AnimatePresence } from 'framer-motion';
import { CUBIC_BEZIER_EASING } from '../src/hooks/useAnimations';

export interface HotelPartnerSummary {
  partnerId: string;
  displayName: string;
  code: string;
  associationId: string;
  associationRole: string;
  associationStatus: string;
  commercialTerms?: {
    id: string;
    rateKind: string;
    rateBps: number;
    fixedAmountCents?: number | null;
    basis: string;
    status: string;
    version: number;
  } | null;
}

export interface HotelCatalogItem {
  id: number;
  slug: string;
  hotelId: string;
  nomeOficial: string;
  tipo: string;
  cidade: string;
  status: string;
  ativo: boolean;
  metadata: Record<string, unknown> | null;
  totalAcomodacoes: number;
  precoMinimoDiaria: number | null;
  precoMaximoDiaria: number | null;
  partnerSummary?: HotelPartnerSummary | null;
}

export interface HotelBookingQuoteResult {
  hotel: {
    id: number;
    hotelId: string;
    nomeOficial: string;
    cidade: string;
  };
  acomodacao?: {
    id: number;
    titulo: string;
    precoDiaria: number;
    capacidadeMax: number;
  };
  stay: {
    checkIn: string;
    checkOut: string;
    nights: number;
    hospedes: number;
  };
  pricing: {
    pricePerNightCents: number;
    nights: number;
    grossTotalCents: number;
    currency: string;
  };
  partnerSplit: {
    hasCommercialPartner: boolean;
    partnerId?: string;
    partnerName?: string;
    rateBps?: number;
    partnerShareCents: number;
    platformShareCents: number;
    termsBasis?: string;
    snapshotPolicy?: Record<string, unknown>;
  };
}

function formatDateISO(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function PartnersPage() {
  const [hotels, setHotels] = useState<HotelCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [cidadeFilter, setCidadeFilter] = useState('todas');

  // Estado do Simulador de Cotação
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [selectedHotel, setSelectedHotel] = useState<HotelCatalogItem | null>(null);
  const [checkIn, setCheckIn] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return formatDateISO(d);
  });
  const [checkOut, setCheckOut] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 10);
    return formatDateISO(d);
  });
  const [hospedes, setHospedes] = useState(2);
  const [quoteResult, setQuoteResult] = useState<HotelBookingQuoteResult | null>(null);
  const [calculatingQuote, setCalculatingQuote] = useState(false);

  const loadHotels = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ items: HotelCatalogItem[] }>('/api/v1/hotels', {
        limit: 100,
      });

      const data = res?.data ?? res;
      const items = Array.isArray(data)
        ? data
        : Array.isArray((data as any)?.items)
        ? (data as any).items
        : [];

      setHotels(items);
    } catch (err) {
      console.error('Failed to load hotels catalog:', err);
      toast.error('Erro ao carregar catálogo de parceiros.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHotels();
  }, [loadHotels]);

  // Lista única de cidades
  const cidades = useMemo(() => {
    const set = new Set<string>();
    hotels.forEach((h) => {
      if (h.cidade) set.add(h.cidade);
    });
    return Array.from(set).sort();
  }, [hotels]);

  // Filtragem dos hotéis
  const filteredHotels = useMemo(() => {
    return hotels.filter((h) => {
      const matchSearch =
        !searchTerm ||
        h.nomeOficial.toLowerCase().includes(searchTerm.toLowerCase()) ||
        h.hotelId.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (h.partnerSummary?.displayName &&
          h.partnerSummary.displayName.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchCidade = cidadeFilter === 'todas' || h.cidade === cidadeFilter;
      return matchSearch && matchCidade;
    });
  }, [hotels, searchTerm, cidadeFilter]);

  // Métricas agregadas
  const stats = useMemo(() => {
    const totalHoteis = hotels.length;
    const totalAcomodacoes = hotels.reduce((acc, h) => acc + (h.totalAcomodacoes || 0), 0);
    const withPartner = hotels.filter((h) => h.partnerSummary?.commercialTerms);
    const avgRateBps =
      withPartner.length > 0
        ? withPartner.reduce((acc, h) => acc + (h.partnerSummary?.commercialTerms?.rateBps || 0), 0) /
          withPartner.length
        : 0;

    const uniquePartners = new Set(
      hotels.map((h) => h.partnerSummary?.displayName).filter(Boolean)
    );

    return {
      totalHoteis,
      totalAcomodacoes,
      totalParceiros: uniquePartners.size,
      avgRatePercent: (avgRateBps / 100).toFixed(1),
    };
  }, [hotels]);

  const handleOpenSimulator = (hotel: HotelCatalogItem) => {
    setSelectedHotel(hotel);
    setQuoteResult(null);
    setSimulatorOpen(true);
  };

  const handleRunQuote = async () => {
    if (!selectedHotel) return;
    setCalculatingQuote(true);
    try {
      const res = await api.post<HotelBookingQuoteResult>('/api/v1/hotels/quote', {
        hotelIdentifier: selectedHotel.hotelId || String(selectedHotel.id),
        checkIn,
        checkOut,
        hospedes,
      });

      const data = (res?.data ?? res) as unknown as HotelBookingQuoteResult;
      if (data && data.pricing) {
        setQuoteResult(data);
        toast.success('Cotação calculada com sucesso!');
      } else {
        toast.error('Não foi possível calcular a cotação.');
      }
    } catch (err: any) {
      console.error('Failed to calculate quote:', err);
      const msg = err?.response?.data?.error || 'Erro ao calcular cotação.';
      toast.error(msg);
    } finally {
      setCalculatingQuote(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="container mx-auto p-6 space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3 text-gray-900 dark:text-white">
              <Handshake className="w-8 h-8 text-blue-600" />
              Portal de Parcerias & Hotéis
            </h1>
            <p className="text-muted-foreground mt-1">
              Catálogo de empreendimentos integrados, termos comerciais ativos e split automatizado da Onda 5.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={loadHotels} disabled={loading}>
              <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
              Atualizar
            </Button>
          </div>
        </div>

        {/* Estatísticas */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Hotéis & Resorts</CardTitle>
              <Building2 className="h-4 w-4 text-blue-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.totalHoteis}</div>
              <p className="text-xs text-muted-foreground">Empreendimentos cadastrados</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Acomodações na Rede</CardTitle>
              <Bed className="h-4 w-4 text-emerald-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.totalAcomodacoes}</div>
              <p className="text-xs text-muted-foreground">Unidades hoteleiras ativas</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Parceiros Comerciais</CardTitle>
              <Users className="h-4 w-4 text-purple-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.totalParceiros}</div>
              <p className="text-xs text-muted-foreground">Redes parceiras ativas</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Repasse Médio Parceiro</CardTitle>
              <Percent className="h-4 w-4 text-amber-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.avgRatePercent}%</div>
              <p className="text-xs text-muted-foreground">Comissão média contratada</p>
            </CardContent>
          </Card>
        </div>

        {/* Filtros e Busca */}
        <div className="flex flex-col sm:flex-row items-center gap-4 bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="Buscar por nome do hotel, código ou parceiro comercial..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 w-full"
            />
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Filter className="w-4 h-4 text-gray-500" />
            <select
              aria-label="Filtrar por cidade"
              value={cidadeFilter}
              onChange={(e) => setCidadeFilter(e.target.value)}
              className="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="todas">Todas as Cidades</option>
              {cidades.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Catálogo de Empreendimentos */}
        {loading ? (
          <div className="text-center py-16">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600 dark:text-gray-400">Carregando catálogo de hotéis parceiros...</p>
          </div>
        ) : filteredHotels.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center">
              <Building2 className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <p className="text-lg font-semibold text-gray-700 dark:text-gray-200">Nenhum hotel parceiro encontrado</p>
              <p className="text-sm text-gray-500 mt-1">Ajuste os filtros de busca para visualizar mais opções.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredHotels.map((hotel) => {
              const partner = hotel.partnerSummary;
              const terms = partner?.commercialTerms;
              const ratePercent = terms?.rateBps ? (terms.rateBps / 100).toFixed(1) : null;

              return (
                <motion.div
                  key={hotel.id}
                  whileHover={{ y: -4 }}
                  transition={{ duration: 0.2, ease: CUBIC_BEZIER_EASING.easeOut }}
                  className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden flex flex-col justify-between"
                >
                  <div className="p-6 space-y-4">
                    {/* Topo do card: Badges */}
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="flex items-center gap-1 text-xs">
                        <MapPin className="w-3 h-3 text-red-500" />
                        {hotel.cidade}
                      </Badge>
                      {hotel.ativo ? (
                        <Badge variant="default" className="bg-emerald-600 hover:bg-emerald-700 text-xs">
                          Ativo na Rede
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-xs">
                          Inativo
                        </Badge>
                      )}
                    </div>

                    {/* Nome do hotel */}
                    <div>
                      <h3 className="font-bold text-lg text-gray-900 dark:text-white line-clamp-1">
                        {hotel.nomeOficial}
                      </h3>
                      <p className="text-xs font-mono text-muted-foreground mt-0.5">
                        ID: {hotel.hotelId}
                      </p>
                    </div>

                    {/* Parceiro Comercial Vinculado */}
                    <div className="p-3 bg-gray-50 dark:bg-gray-900/60 rounded-lg border border-gray-100 dark:border-gray-800 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-500 flex items-center gap-1">
                          <Handshake className="w-3.5 h-3.5 text-blue-500" />
                          Parceiro Comercial:
                        </span>
                        <span className="font-semibold text-gray-900 dark:text-gray-100">
                          {partner?.displayName || 'RSV360 Próprio'}
                        </span>
                      </div>

                      {terms ? (
                        <div className="flex items-center justify-between text-xs pt-1 border-t border-gray-200/50 dark:border-gray-700/50">
                          <span className="text-gray-500">Comissão Parceiro:</span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            {ratePercent}% ({terms.basis === 'booking_gross' ? 'Bruto' : 'Líquido'})
                          </span>
                        </div>
                      ) : (
                        <div className="text-xs text-muted-foreground italic">
                          Termos padrão da plataforma
                        </div>
                      )}
                    </div>

                    {/* Informações de diárias e acomodações */}
                    <div className="flex items-center justify-between text-sm pt-2">
                      <div className="flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
                        <Bed className="w-4 h-4 text-gray-400" />
                        <span>{hotel.totalAcomodacoes} unid.</span>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-muted-foreground block">A partir de</span>
                        <span className="font-bold text-blue-600 dark:text-blue-400">
                          {hotel.precoMinimoDiaria
                            ? `R$ ${hotel.precoMinimoDiaria.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                            : 'Consulte'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Rodapé com botão de simular cotação */}
                  <div className="p-4 bg-gray-50 dark:bg-gray-900/30 border-t border-gray-100 dark:border-gray-700">
                    <Button
                      variant="outline"
                      className="w-full flex items-center justify-center gap-2 text-sm"
                      onClick={() => handleOpenSimulator(hotel)}
                    >
                      <Calculator className="w-4 h-4 text-blue-600" />
                      Simular Split de Cotação
                    </Button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Modal / Painel de Simulação de Cotação da Parceria */}
        <AnimatePresence>
          {simulatorOpen && selectedHotel && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                transition={{ duration: 0.25, ease: CUBIC_BEZIER_EASING.easeOut }}
                className="bg-white dark:bg-gray-800 rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-gray-200 dark:border-gray-700 max-h-[90vh] overflow-y-auto space-y-6"
              >
                {/* Header do Modal */}
                <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-blue-50 dark:bg-blue-900/40 rounded-xl text-blue-600">
                      <Calculator className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                        Simulador de Split do Parceiro
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        {selectedHotel.nomeOficial} — {selectedHotel.cidade}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setSimulatorOpen(false)}
                    className="text-gray-400 hover:text-gray-600 text-lg font-bold p-1"
                  >
                    ✕
                  </button>
                </div>

                {/* Formulário de Parâmetros da Estadia */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-gray-600 dark:text-gray-300 block mb-1">
                      Check-in
                    </label>
                    <Input
                      type="date"
                      value={checkIn}
                      onChange={(e) => setCheckIn(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-600 dark:text-gray-300 block mb-1">
                      Check-out
                    </label>
                    <Input
                      type="date"
                      value={checkOut}
                      onChange={(e) => setCheckOut(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-600 dark:text-gray-300 block mb-1">
                      Hóspedes
                    </label>
                    <Input
                      type="number"
                      min={1}
                      max={10}
                      value={hospedes}
                      onChange={(e) => setHospedes(Number(e.target.value) || 1)}
                    />
                  </div>
                </div>

                {/* Botão de Calcular */}
                <Button
                  onClick={handleRunQuote}
                  disabled={calculatingQuote}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center gap-2"
                >
                  {calculatingQuote ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      Calculando via Hotel Engine...
                    </>
                  ) : (
                    <>
                      <DollarSign className="w-4 h-4" />
                      Calcular Cotação e Divisão
                    </>
                  )}
                </Button>

                {/* Resultado da Cotação */}
                {quoteResult && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: CUBIC_BEZIER_EASING.easeOut }}
                    className="p-5 bg-gray-50 dark:bg-gray-900/60 rounded-xl border border-gray-200 dark:border-gray-700 space-y-4"
                  >
                    <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 pb-3">
                      <div>
                        <span className="text-xs text-muted-foreground uppercase font-semibold">
                          Total da Reserva ({quoteResult.stay.nights} noites)
                        </span>
                        <div className="text-2xl font-bold text-gray-900 dark:text-white">
                          R$ {(quoteResult.pricing.grossTotalCents / 100).toLocaleString('pt-BR', {
                            minimumFractionDigits: 2,
                          })}
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-muted-foreground block">Valor da Diária</span>
                        <span className="font-semibold text-gray-700 dark:text-gray-200">
                          R$ {(quoteResult.pricing.pricePerNightCents / 100).toLocaleString('pt-BR', {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                    </div>

                    {/* Breakdown de Split do Parceiro */}
                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg border border-emerald-200 dark:border-emerald-800">
                        <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 block">
                          Repasse do Parceiro (
                          {quoteResult.partnerSplit.rateBps
                            ? `${(quoteResult.partnerSplit.rateBps / 100).toFixed(1)}%`
                            : '0%'}
                          )
                        </span>
                        <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                          R$ {(quoteResult.partnerSplit.partnerShareCents / 100).toLocaleString('pt-BR', {
                            minimumFractionDigits: 2,
                          })}
                        </div>
                        <span className="text-[11px] text-emerald-600 dark:text-emerald-500">
                          {quoteResult.partnerSplit.partnerName || 'Parceiro Comercial'}
                        </span>
                      </div>

                      <div className="p-3 bg-blue-50 dark:bg-blue-950/40 rounded-lg border border-blue-200 dark:border-blue-800">
                        <span className="text-xs font-semibold text-blue-800 dark:text-blue-300 block">
                          Margem da Plataforma RSV360
                        </span>
                        <div className="text-lg font-bold text-blue-700 dark:text-blue-400 mt-1">
                          R$ {(quoteResult.partnerSplit.platformShareCents / 100).toLocaleString('pt-BR', {
                            minimumFractionDigits: 2,
                          })}
                        </div>
                        <span className="text-[11px] text-blue-600 dark:text-blue-500">
                          Retenção operacional
                        </span>
                      </div>
                    </div>
                  </motion.div>
                )}

                <div className="flex justify-end pt-2">
                  <Button variant="outline" onClick={() => setSimulatorOpen(false)}>
                    Fechar
                  </Button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </ProtectedRoute>
  );
}
