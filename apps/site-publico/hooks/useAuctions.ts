'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  parseAuctionFromApi,
  parseAuctionMapCoords,
  parseBidFromApi,
  type ParsedAuction,
  type ParsedBid,
} from '@/lib/schemas/auction-fetch-schemas';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

function getAuthHeaders(): HeadersInit {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export type Auction = ParsedAuction;
export type Bid = ParsedBid;

export type AuctionFilters = {
  status?: string;
  enterprise_id?: number;
  property_id?: number;
  accommodation_id?: number;
  search?: string;
  checkIn?: string;
  checkOut?: string;
  minPrice?: number;
  maxPrice?: number;
};

function safeApiErrorMessage(raw: unknown, fallback: string): string {
  if (raw && typeof raw === 'object' && 'message' in raw) {
    const m = (raw as { message?: unknown }).message;
    if (typeof m === 'string') {
      return m.replace(/[\r\n\u2028\u2029]/g, ' ').slice(0, 200);
    }
  }
  return fallback;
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
      const auctionsList = rawList.map((item: unknown) => parseAuctionFromApi(item));

      try {
        const mapRes = await fetch(`${API_BASE_URL}/api/v1/auctions/map-data`, { headers: getAuthHeaders() });
        if (mapRes.ok) {
          const mapData = await mapRes.json();
          const mapDataMap = parseAuctionMapCoords(mapData);

          return auctionsList.map((auction) => {
            const mapItem = mapDataMap.get(auction.id);
            return parseAuctionFromApi({
              ...auction,
              latitude:
                mapItem?.lat != null && !isNaN(mapItem.lat) ? mapItem.lat : auction.latitude,
              longitude:
                mapItem?.lng != null && !isNaN(mapItem.lng) ? mapItem.lng : auction.longitude,
            });
          });
        }
      } catch (mapError) {
        console.warn('Failed to fetch map data for auctions');
      }

      return auctionsList;
    },
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchInterval: false,
    enabled: typeof window !== 'undefined',
  });
}

export function useAuctions(filters?: AuctionFilters) {
  const { data: auctions = [], isLoading: loading, error } = useAuctionsQuery(filters);

  return {
    auctions,
    loading,
    error: error ? (error instanceof Error ? error.message : 'Unknown error') : null,
  };
}

export function useAuction(id: string | number) {
  const numericId = Number(id) || 0;
  const { data: auction = null, isLoading: loading, error, refetch } = useQuery({
    queryKey: ['auction', numericId],
    queryFn: async (): Promise<Auction | null> => {
      const res = await fetch(`${API_BASE_URL}/api/v1/auctions/${numericId}`, { headers: getAuthHeaders() });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error('Failed to fetch auction');
      const data = await res.json();
      const raw = data?.data ?? data;
      return parseAuctionFromApi(raw);
    },
    enabled: numericId > 0,
    staleTime: 3 * 1000,
    refetchInterval: (query) => {
      const current = query.state.data;
      if (current && current.status === 'active') {
        return 3000;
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

export function useBids(auctionId: string | number) {
  const numericId = Number(auctionId) || 0;
  const { data: bids = [], isLoading: loading, error, refetch } = useQuery({
    queryKey: ['bids', numericId],
    queryFn: async (): Promise<Bid[]> => {
      const res = await fetch(`${API_BASE_URL}/api/v1/auctions/${numericId}/bids`, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Failed to fetch bids');
      const data = await res.json();
      const list = Array.isArray(data.data) ? data.data : (Array.isArray(data) ? data : []);
      return list.map((item: unknown) => parseBidFromApi(item));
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
        throw new Error(safeApiErrorMessage(err, 'Failed to place bid'));
      }
      const body = await res.json();
      const raw = body?.data ?? body;
      return parseBidFromApi(raw);
    },
    onSuccess: (_, { auctionId }) => {
      const numericId = Number(auctionId) || 0;
      queryClient.invalidateQueries({ queryKey: ['auction', numericId] });
      queryClient.invalidateQueries({ queryKey: ['bids', numericId] });
      queryClient.invalidateQueries({ queryKey: ['auctions'] });
    },
  });

  const placeBid = async (auctionId: string | number, amount: number, token?: string) => {
    return mutation.mutateAsync({
      auctionId: Number(auctionId) || 0,
      amount: Number(amount) || 0,
      token: token ? String(token) : undefined,
    });
  };

  return {
    placeBid,
    loading: mutation.isPending,
    error: mutation.error ? (mutation.error instanceof Error ? mutation.error.message : 'Unknown error') : null,
  };
}