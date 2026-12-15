import { z } from 'zod';

const auctionStatusSchema = z.enum(['scheduled', 'active', 'finished', 'cancelled']);
const bidStatusSchema = z.enum(['pending', 'accepted', 'rejected', 'outbid']);

export const auctionSchema = z.object({
  id: z.number().int().nonnegative(),
  enterprise_id: z.number().int().nonnegative(),
  property_id: z.number().int().nonnegative().optional(),
  accommodation_id: z.number().int().nonnegative().optional(),
  title: z.string().max(500),
  description: z.string().max(5000).optional(),
  start_price: z.number().finite().nonnegative(),
  current_price: z.number().finite().nonnegative(),
  min_increment: z.number().finite().nonnegative(),
  reserve_price: z.number().finite().nonnegative().optional(),
  start_date: z.string().max(40),
  end_date: z.string().max(40),
  status: auctionStatusSchema,
  winner_id: z.number().int().nonnegative().optional(),
  winner_bid_id: z.number().int().nonnegative().optional(),
  created_at: z.string().max(40),
  updated_at: z.string().max(40),
  enterprise_name: z.string().max(200).optional(),
  property_name: z.string().max(200).optional(),
  accommodation_name: z.string().max(200).optional(),
  total_bids: z.number().int().nonnegative().optional(),
  highest_bid: z.number().finite().nonnegative().optional(),
  auction_participants: z.number().int().nonnegative().optional(),
  latitude: z.number().finite().optional(),
  longitude: z.number().finite().optional(),
});

export type ParsedAuction = z.infer<typeof auctionSchema>;

export const bidSchema = z.object({
  id: z.number().int().nonnegative(),
  auction_id: z.number().int().nonnegative(),
  customer_id: z.number().int().nonnegative(),
  amount: z.number().finite().nonnegative(),
  status: bidStatusSchema,
  created_at: z.string().max(40),
  updated_at: z.string().max(40),
  customer_name: z.string().max(200).optional(),
  customer_email: z.string().max(254).optional(),
});

export type ParsedBid = z.infer<typeof bidSchema>;

const mapCoordItemSchema = z.object({
  id: z.coerce.number().int().nonnegative(),
  lat: z.coerce.number().finite().optional(),
  lng: z.coerce.number().finite().optional(),
});

export function parseAuctionFromApi(raw: unknown): ParsedAuction {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return auctionSchema.parse({
    id: Number(r.id) || 0,
    enterprise_id: Number(r.enterprise_id) || 0,
    property_id: r.property_id != null ? Number(r.property_id) : undefined,
    accommodation_id: r.accommodation_id != null ? Number(r.accommodation_id) : undefined,
    title: String(r.title ?? ''),
    description: r.description != null ? String(r.description) : undefined,
    start_price: Number(r.start_price) || 0,
    current_price: Number(r.current_price) || 0,
    min_increment: Number(r.min_increment) || 0,
    reserve_price: r.reserve_price != null ? Number(r.reserve_price) : undefined,
    start_date: String(r.start_date ?? ''),
    end_date: String(r.end_date ?? ''),
    status: r.status,
    winner_id: r.winner_id != null ? Number(r.winner_id) : undefined,
    winner_bid_id: r.winner_bid_id != null ? Number(r.winner_bid_id) : undefined,
    created_at: String(r.created_at ?? ''),
    updated_at: String(r.updated_at ?? ''),
    enterprise_name: r.enterprise_name != null ? String(r.enterprise_name) : undefined,
    property_name: r.property_name != null ? String(r.property_name) : undefined,
    accommodation_name: r.accommodation_name != null ? String(r.accommodation_name) : undefined,
    total_bids: r.total_bids != null ? Number(r.total_bids) : undefined,
    highest_bid: r.highest_bid != null ? Number(r.highest_bid) : undefined,
    auction_participants:
      r.auction_participants != null ? Number(r.auction_participants) : undefined,
    latitude: r.latitude != null ? Number(r.latitude) : undefined,
    longitude: r.longitude != null ? Number(r.longitude) : undefined,
  });
}

export function parseBidFromApi(raw: unknown): ParsedBid {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return bidSchema.parse({
    id: Number(r.id) || 0,
    auction_id: Number(r.auction_id) || 0,
    customer_id: Number(r.customer_id) || 0,
    amount: Number(r.amount) || 0,
    status: r.status,
    created_at: String(r.created_at ?? ''),
    updated_at: String(r.updated_at ?? ''),
    customer_name: r.customer_name != null ? String(r.customer_name) : undefined,
    customer_email: r.customer_email != null ? String(r.customer_email) : undefined,
  });
}

export function parseAuctionMapCoords(raw: unknown): Map<number, { lat?: number; lng?: number }> {
  const list = Array.isArray(raw) ? raw : [];
  const map = new Map<number, { lat?: number; lng?: number }>();
  for (const item of list) {
    const parsed = mapCoordItemSchema.safeParse(item);
    if (parsed.success) {
      const { id, lat, lng } = parsed.data;
      map.set(id, { lat, lng });
    }
  }
  return map;
}

/** Revalida leilões já em cache (quebra taint para sinks React). */
export function revalidateAuctionList(auctions: ParsedAuction[]): ParsedAuction[] {
  return auctions.map((a) => auctionSchema.parse(a));
}