'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useBidMutation } from '@/hooks/useAuctions';
import { Auction } from '@/hooks/useAuctions';
import { Gavel, AlertCircle } from 'lucide-react';

interface BidFormProps {
  auction: Auction;
  onBidPlaced?: () => void;
  token?: string | null;
}

export function BidForm({ auction, onBidPlaced, token }: BidFormProps) {
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const { placeBid, loading } = useBidMutation();
  const isLoggedIn = !!token;

  const minBid = auction.current_price + auction.min_increment;
  const loginUrl = `/login?redirect=${encodeURIComponent(`/leiloes/${auction.id}`)}`;

  const handleQuickIncrement = (increment: number) => {
    setError(null);
    setSuccessMessage(null);
    const calculated = minBid + increment;
    setAmount(calculated.toFixed(2));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLoggedIn) return;
    setError(null);
    setSuccessMessage(null);

    const bidAmount = parseFloat(amount || minBid.toString());
    
    if (isNaN(bidAmount) || bidAmount < minBid) {
      setError(`O lance mínimo é R$ ${minBid.toFixed(2)}`);
      return;
    }

    try {
      await placeBid(auction.id, bidAmount, token ?? undefined);
      setAmount('');
      setSuccessMessage(`Lance de R$ ${bidAmount.toFixed(2)} registrado com sucesso!`);
      if (onBidPlaced) {
        onBidPlaced();
      }
      setTimeout(() => {
        setSuccessMessage(null);
      }, 5000);
    } catch (err: any) {
      setError(err?.message || 'Erro ao realizar lance. Tente novamente.');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {isLoggedIn ? (
        <>
          <div>
            <label htmlFor="amount" className="block text-sm font-medium text-gray-700 mb-2">
              Valor do Lance
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500 font-semibold">R$</span>
              <input
                type="number"
                id="amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                min={minBid}
                step="0.01"
                placeholder={minBid.toFixed(2)}
                className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-semibold text-lg"
                required
              />
            </div>
            <p className="mt-1.5 text-xs text-gray-500">
              Lance mínimo sugerido: <strong className="text-gray-800">R$ {minBid.toFixed(2)}</strong> (atual: R$ {auction.current_price.toFixed(2)} + inc: R$ {auction.min_increment.toFixed(2)})
            </p>
          </div>

          {/* Atalhos de Incremento Rápido */}
          <div>
            <div className="text-xs font-semibold text-gray-600 mb-1.5">Lances Rápidos:</div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleQuickIncrement(0)}
                className="py-1.5 px-2 text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-800 rounded border border-gray-300 transition-colors"
              >
                Mínimo (+R$ 0)
              </button>
              <button
                type="button"
                onClick={() => handleQuickIncrement(20)}
                className="py-1.5 px-2 text-xs font-medium bg-blue-50 hover:bg-blue-100 text-blue-700 rounded border border-blue-200 transition-colors"
              >
                +R$ 20
              </button>
              <button
                type="button"
                onClick={() => handleQuickIncrement(50)}
                className="py-1.5 px-2 text-xs font-medium bg-blue-50 hover:bg-blue-100 text-blue-700 rounded border border-blue-200 transition-colors"
              >
                +R$ 50
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-center space-x-2 text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <span className="text-sm font-medium">{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="flex items-center space-x-2 text-green-700 bg-green-50 border border-green-200 rounded-lg p-3 animate-fade-in">
              <span className="text-base">✅</span>
              <span className="text-sm font-semibold">{successMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 text-white py-3 px-4 rounded-lg hover:bg-blue-700 transition-colors duration-200 font-semibold flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg"
          >
            <Gavel className="w-5 h-5" />
            <span>{loading ? 'Confirmando Lance...' : 'Dar Lance Agora'}</span>
          </button>
        </>
      ) : (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-center space-y-3">
          <p className="text-amber-800 font-medium">Faça login para participar deste leilão</p>
          <Link
            href={loginUrl}
            className="inline-flex items-center justify-center bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-lg transition-colors"
          >
            Fazer login
          </Link>
        </div>
      )}
    </form>
  );
}
