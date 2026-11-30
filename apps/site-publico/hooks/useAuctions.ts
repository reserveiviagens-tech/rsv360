'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

function getAuthHeaders(): HeadersInit {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export interface Auction {
  id: number;
  enterprise_id: number;
  property_id?: number;
  accommodation_id?: number;
  title: string;
  description?: string;
  start_price: number;
  current_price: number;
  min_increment: number;
  reserve_price?: number;
  start_date: string;
  end_date: string;
  status: 'scheduled' | 'active' | 'finished' | 'cancelled';
  winner_id?: number;
  winner_bid_id?: number;
  created_at: string;
  updated_at: string;
  enterprise_name?: string;
  property_name?: string;
  accommodation_name?: string;
  total_bids?: number;
  highest_bid?: number;
  auction_participants?: number;
  // Coordenadas geográficas (do enterprise ou property relacionado)
  latitude?: number;
  longitude?: number;
}

export interface Bid {
  id: number;
  auction_id: number;
  customer_id: number;
  amount: number;
  status: 'pending' | 'accepted' | 'rejected' | 'outbid';
  created_at: string;
  updated_at: string;
  customer_name?: string;
  customer_email?: string;
}

export type AuctionFilters = {
  status?: string;
  enterprise_id?: number;
  property_id?: number;
  accommodation_id?: number;
  search?: string;
  checkIn?: string; // ISO date string
  checkOut?: string; // ISO date string
  minPrice?: number;
  maxPrice?: number;
};

function sanitizeAuction(raw: any): Auction {
  return {
    id: Number(raw?.id) || 0,
    enterprise_id: Number(raw?.enterprise_id) || 0,
    property_id: raw?.property_id != null ? Number(raw.property_id) : undefined,
    accommodation_id: raw?.accommodation_id != null ? Number(raw.accommodation_id) : undefined,
    title: String(raw?.title || ''),
    description: raw?.description ? String(raw.description) : undefined,
    start_price: Number(raw?.start_price) || 0,
    current_price: Number(raw?.current_price) || 0,
    min_increment: Number(raw?.min_increment) || 0,
    reserve_price: raw?.reserve_price != null ? Number(raw.reserve_price) : undefined,
    start_date: String(raw?.start_date || ''),
    end_date: String(raw?.end_date || ''),
    status: (raw?.status as Auction['status']) || 'scheduled',
    winner_id: raw?.winner_id != null ? Number(raw.winner_id) : undefined,
    winner_bid_id: raw?.winner_bid_id != null ? Number(raw.winner_bid_id) : undefined,
    created_at: String(raw?.created_at || ''),
    updated_at: String(raw?.updated_at || ''),
    enterprise_name: raw?.enterprise_name ? String(raw.enterprise_name) : undefined,
    property_name: raw?.property_name ? String(raw.property_name) : undefined,
    accommodation_name: raw?.accommodation_name ? String(raw.accommodation_name) : undefined,
    total_bids: raw?.total_bids != null ? Number(raw.total_bids) : undefined,
    highest_bid: raw?.highest_bid != null ? Number(raw.highest_bid) : undefined,
    auction_participants: raw?.auction_participants != null ? Number(raw.auction_participants) : undefined,
    latitude: raw?.latitude != null ? Number(raw.latitude) : undefined,
    longitude: raw?.longitude != null ? Number(raw.longitude) : undefined,
  };
}

function sanitizeBid(raw: any): Bid {
  return {
    id: Number(raw?.id) || 0,
    auction_id: Number(raw?.auction_id) || 0,
    customer_id: Number(raw?.customer_id) || 0,
    amount: Number(raw?.amount) || 0,
    status: (raw?.status as Bid['status']) || 'pending',
    created_at: String(raw?.created_at || ''),
    updated_at: String(raw?.updated_at || ''),
    customer_name: raw?.customer_name ? String(raw.customer_name) : undefined,
    customer_email: raw?.customer_email ? String(raw.customer_email) : undefined,
  };
}

export function useAuctionsQuery(filters?: AuctionFilters) {
  return useQuery({
    queryKey: ['auctions', filters],
    queryFn: async (): Promise<Auction[]> => {
      const params = new URLSearchParams();
      if (filters?.status) params.set('status', filters.status);
      if (filters?.enterprise_id) params.set('enterprise_id', filters.enterprise_id.toString());
      if (filters?.property_id) params.set('property_id', filters.property_id.toString());
      if (filters?.accommodation_id) params.set('accommodation_id', filters.accommodation_id.toString());
      if (filters?.search) params.set('search', filters.search);
      if (filters?.checkIn) params.set('checkIn', filters.checkIn);
      if (filters?.checkOut) params.set('checkOut', filters.checkOut);
      if (filters?.minPrice != null && !Number.isNaN(filters.minPrice)) params.set('minPrice', filters.minPrice.toString());
      if (filters?.maxPrice != null && !Number.isNaN(filters.maxPrice)) params.set('maxPrice', filters.maxPrice.toString());
      const url = `${API_BASE_URL}/api/v1/auctions/active${params.toString() ? `?${params.toString()}` : ''}`;
      
      let res: Response;
      try {
        res = await fetch(url, { 
          headers: getAuthHeaders(),
          signal: AbortSignal.timeout(10000),
        });
      } catch (fetchError) {
        if (fetchError instanceof Error && fetchError.name === 'AbortError') {
          throw new Error('Timeout ao conectar com o servidor. Verifique se o backend está rodando.');
        }
        if (fetchError instanceof TypeError && fetchError.message.includes('Failed to fetch')) {
          throw new Error('Não foi possível conectar ao servidor. Verifique se o backend está rodando na porta 5000.');
        }
        throw new Error(`Erro ao buscar leilões: ${fetchError instanceof Error ? fetchError.message : 'Erro desconhecido'}`);
      }
      
      if (!res.ok) {
        const errorText = await res.text().catch(() => '');
        throw new Error(`Erro ao buscar leilões (${res.status}): ${errorText || res.statusText}`);
      }
      
      const data = await res.json();
      const rawList = Array.isArray(data) ? data : (Array.isArray(data.data) ? data.data : []);
      const auctionsList = rawList.map(sanitizeAuction);
      
      try {
        const mapRes = await fetch(`${API_BASE_URL}/api/v1/auctions/map-data`, { headers: getAuthHeaders() });
        if (mapRes.ok) {
          const mapData = await mapRes.json();
          const mapDataMap = new Map<number, { lat?: number; lng?: number }>(
            (Array.isArray(mapData) ? mapData : []).map((item: any) => [Number(item.id), { lat: Number(item.lat), lng: Number(item.lng) }])
          );
          
          return auctionsList.map((auction: Auction) => {
            const mapItem = mapDataMap.get(auction.id);
            return {
              ...auction,
              latitude: mapItem?.lat != null && !isNaN(mapItem.lat) ? mapItem.lat : auction.latitude,
              longitude: mapItem?.lng != null && !isNaN(mapItem.lng) ? mapItem.lng : auction.longitude,
            };
          });
        }
      } catch (mapError) {
        console.warn('Failed to fetch map data for auctions:', mapError);
      }
      
      return auctionsList;
    },
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchInterval: false,
    enabled: typeof window !== 'undefined',
  });
}

/**
 * Hook para buscar leilões ativos (React Query)
 */
export function useAuctions(filters?: AuctionFilters) {
  const { data: auctions = [], isLoading: loading, error } = useAuctionsQuery(filters);

  return {
    auctions,
    loading,
    error: error ? (error instanceof Error ? error.message : 'Unknown error') : null,
  };
}

/**
 * Hook para buscar um leilão específico (React Query)
 */
export function useAuction(id: string | number) {
  const numericId = Number(id) || 0;
  const { data: auction = null, isLoading: loading, error, refetch } = useQuery({
    queryKey: ['auction', numericId],
    queryFn: async (): Promise<Auction | null> => {
      const res = await fetch(`${API_BASE_URL}/api/v1/auctions/${numericId}`, { headers: getAuthHeaders() });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error('Failed to fetch auction');
      const data = await res.json();
      const raw = data?.data || data;
      return sanitizeAuction(raw);
    },
    enabled: numericId > 0,
    staleTime: 3 * 1000,
    refetchInterval: (query) => {
      const current = query.state.data;
      if (current && current.status === 'active') {
        return 3000; // Polling rápido a cada 3 segundos em leilão ativo para sincronizar Anti-Sniping e lances de concorrentes
      }
      return false;
    },
    refetchIntervalInBackground: true,
  });

  return {
    auction,
    loading,
    error: error ? (error instanceof Error ? error.message : 'Unknown error') : null,
    refetch,
  };
}

/**
 * Hook para buscar lances de um leilão (React Query)
 */
export function useBids(auctionId: string | number) {
  const numericId = Number(auctionId) || 0;
  const { data: bids = [], isLoading: loading, error, refetch } = useQuery({
    queryKey: ['bids', numericId],
    queryFn: async (): Promise<Bid[]> => {
      const res = await fetch(`${API_BASE_URL}/api/v1/auctions/${numericId}/bids`, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Failed to fetch bids');
      const data = await res.json();
      const list = Array.isArray(data.data) ? data.data : (Array.isArray(data) ? data : []);
      return list.map(sanitizeBid);
    },
    enabled: numericId > 0,
    staleTime: 3 * 1000,
    refetchInterval: 3000,
    refetchIntervalInBackground: true,
  });

  return {
    bids,
    loading,
    error: error ? (error instanceof Error ? error.message : 'Unknown error') : null,
    refetch,
  };
}

/**
 * Hook para fazer lance (React Query mutation + invalidação)
 */
export function useBidMutation() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async ({
      auctionId,
      amount,
      token,
    }: { auctionId: string | number; amount: number; token?: string }) => {
      const numericAuctionId = Number(auctionId) || 0;
      const numericAmount = Number(amount) || 0;
      const headers: HeadersInit = { 'Content-Type': 'application/json' };
      const t = token ? String(token) : (typeof window !== 'undefined' ? (localStorage.getItem('access_token') || localStorage.getItem('token')) : null);
      if (t) headers['Authorization'] = `Bearer ${t}`;
      const res = await fetch(`${API_BASE_URL}/api/v1/auctions/${numericAuctionId}/bids`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ amount: numericAmount }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: 'Failed to place bid' }));
        throw new Error(err.message || 'Failed to place bid');
      }
      return res.json();
    },
    onSuccess: (_, { auctionId }) => {
      const numericId = Number(auctionId) || 0;
      queryClient.invalidateQueries({ queryKey: ['auction', numericId] });
      queryClient.invalidateQueries({ queryKey: ['bids', numericId] });
      queryClient.invalidateQueries({ queryKey: ['auctions'] });
    },
  });

  const placeBid = async (auctionId: string | number, amount: number, token?: string) => {
    return mutation.mutateAsync({ auctionId: Number(auctionId) || 0, amount: Number(amount) || 0, token: token ? String(token) : undefined });
  };

  return {
    placeBid,
    loading: mutation.isPending,
    error: mutation.error ? (mutation.error instanceof Error ? mutation.error.message : 'Unknown error') : null,
  };
}
